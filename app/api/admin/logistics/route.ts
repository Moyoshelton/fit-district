import { NextResponse } from "next/server";
import { createClient } from "../../../../lib/supabase/server";
import { createAdminClient } from "../../../../lib/supabase/admin";

const statuses = ["pending","label_created","in_transit","out_for_delivery","delivered","failed","returned"];
const methods = ["direct_seller","central_collection"];
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

async function access() {
  const session = await createClient();
  const {data:{user},error} = await session.auth.getUser();
  if (error || !user) return {response:NextResponse.json({error:"Authentication required."},{status:401})};
  const admin = createAdminClient();
  const {data:record,error:adminError} = await admin.from("platform_admins").select("id").eq("user_id",user.id).eq("is_active",true).maybeSingle();
  if (adminError || !record) return {response:NextResponse.json({error:"Platform administrator access required."},{status:403})};
  return {user,admin,response:null};
}
async function body(request:Request) {
  try {
    const raw=await request.text();
    if(raw.length>8192) return {error:NextResponse.json({error:"Request body too large."},{status:413})};
    const value=JSON.parse(raw);
    if(!value || typeof value!=="object" || Array.isArray(value)) throw new Error();
    return {value:value as Record<string,unknown>};
  } catch { return {error:NextResponse.json({error:"A valid JSON object is required."},{status:400})}; }
}

export async function GET() {
  const a=await access(); if(a.response)return a.response;
  const {data,error}=await a.admin.from("seller_orders")
    .select("id,seller_order_number,status,created_at,orders!inner(id,order_number,status,payment_method,shipping_address,created_at,payments(status,created_at)),seller_stores(name),shipments(id,carrier_name,tracking_number,tracking_url,status,estimated_delivery_at,dispatched_at,delivered_at,updated_at),fulfilment_assignments(id,fulfilment_method,fulfilment_centre_id)")
    .order("created_at",{ascending:false}).limit(100);
  if(error)return NextResponse.json({error:"Unable to load delivery orders."},{status:503});
  return NextResponse.json({sellerOrders:data??[]},{headers:{"Cache-Control":"no-store"}});
}

export async function POST(request:Request) {
  const a=await access(); if(a.response)return a.response;
  const parsed=await body(request); if(parsed.error)return parsed.error;
  const input=parsed.value!;
  if(typeof input.sellerOrderId!=="string" || !uuid.test(input.sellerOrderId))return NextResponse.json({error:"A valid seller order is required."},{status:400});
  if(typeof input.fulfilmentMethod!=="string" || !methods.includes(input.fulfilmentMethod as typeof methods[number]))return NextResponse.json({error:"Choose a valid fulfilment route."},{status:400});
  if(input.fulfilmentMethod==="central_collection" && (typeof input.fulfilmentCentreId!=="string" || !uuid.test(input.fulfilmentCentreId)))return NextResponse.json({error:"Choose an active hub."},{status:400});
  const {data:so,error:soError}=await a.admin.from("seller_orders").select("id,order_id,orders!inner(id,status,payment_method,shipping_address,payments(status))").eq("id",input.sellerOrderId).maybeSingle();
  if(soError || !so)return NextResponse.json({error:"Seller order not found."},{status:404});
  const order=Array.isArray(so.orders)?so.orders[0]:so.orders;
  const paid=Array.isArray(order?.payments) && order.payments.some((p:{status:string})=>p.status==="succeeded");
  if(order?.payment_method==="ecocash_eip" && !paid)return NextResponse.json({error:"EcoCash payment must be confirmed before dispatch."},{status:409});
  if(order?.payment_method==="offline_beta" && !["confirmed","processing","shipped"].includes(order.status))return NextResponse.json({error:"Confirm the offline payment and order before dispatch."},{status:409});
  if(["cancelled","refunded"].includes(order?.status))return NextResponse.json({error:"Cancelled or refunded orders cannot be dispatched."},{status:409});
  let centreId:string|null=null;
  if(input.fulfilmentMethod==="central_collection"){
    const {data:centre}=await a.admin.from("fulfilment_centres").select("id").eq("id",input.fulfilmentCentreId as string).eq("is_active",true).maybeSingle();
    if(!centre)return NextResponse.json({error:"The selected hub is unavailable."},{status:400});
    centreId=centre.id;
  }
  const {data:existing}=await a.admin.from("shipments").select("id").eq("seller_order_id",so.id).maybeSingle();
  if(existing)return NextResponse.json({error:"A shipment already exists. Update its tracking details instead."},{status:409});
  const carrier=typeof input.carrierName==="string"?input.carrierName.trim().slice(0,120):"";
  const tracking=typeof input.trackingNumber==="string"?input.trackingNumber.trim().slice(0,120):"";
  const url=typeof input.trackingUrl==="string"?input.trackingUrl.trim().slice(0,500):"";
  if(url && !/^https:\/\//i.test(url))return NextResponse.json({error:"Tracking URL must start with https://."},{status:400});
  const eta=typeof input.estimatedDeliveryAt==="string" && input.estimatedDeliveryAt?new Date(input.estimatedDeliveryAt):null;
  if(eta && Number.isNaN(eta.getTime()))return NextResponse.json({error:"Invalid estimated delivery date."},{status:400});
  const {data:assignment,error:assignError}=await a.admin.from("fulfilment_assignments").upsert({seller_order_id:so.id,fulfilment_method:input.fulfilmentMethod,fulfilment_centre_id:centreId,assigned_by:a.user!.id},{onConflict:"seller_order_id"}).select("id").single();
  if(assignError)return NextResponse.json({error:"Could not save fulfilment assignment."},{status:503});
  const {data:shipment,error}=await a.admin.from("shipments").insert({seller_order_id:so.id,carrier_name:carrier||null,tracking_number:tracking||null,tracking_url:url||null,status:"pending",delivery_address:order.shipping_address,estimated_delivery_at:eta?.toISOString()??null}).select("id,status").single();
  if(error)return NextResponse.json({error:"Shipment could not be created. Check the order and retry."},{status:503});
  const {error:eventError}=await a.admin.from("fulfilment_events").insert({seller_order_id:so.id,shipment_id:shipment.id,event_type:"shipment_created",description:"Shipment created and fulfilment route assigned.",recorded_by:a.user!.id});
  if(eventError)return NextResponse.json({error:"Shipment exists, but its first tracking event failed. Contact support before retrying."},{status:503});
  return NextResponse.json({shipment,assignmentId:assignment.id},{status:201});
}

export async function PATCH(request:Request) {
  const a=await access(); if(a.response)return a.response;
  const parsed=await body(request); if(parsed.error)return parsed.error;
  const input=parsed.value!;
  if(typeof input.shipmentId!=="string" || !uuid.test(input.shipmentId))return NextResponse.json({error:"A valid shipment is required."},{status:400});
  if(typeof input.status!=="string" || !statuses.includes(input.status as typeof statuses[number]))return NextResponse.json({error:"Choose a valid shipment status."},{status:400});
  if(input.status==="delivered" && (typeof input.deliveryConfirmation!=="string" || input.deliveryConfirmation.trim().length<3))return NextResponse.json({error:"Delivery confirmation is required."},{status:400});
  const {data:current}=await a.admin.from("shipments").select("id,seller_order_id,status").eq("id",input.shipmentId).maybeSingle();
  if(!current)return NextResponse.json({error:"Shipment not found."},{status:404});
  const update:Record<string,string|null>={status:input.status};
  if(typeof input.carrierName==="string")update.carrier_name=input.carrierName.trim().slice(0,120)||null;
  if(typeof input.trackingNumber==="string")update.tracking_number=input.trackingNumber.trim().slice(0,120)||null;
  if(typeof input.trackingUrl==="string"){const url=input.trackingUrl.trim();if(url && !/^https:\/\//i.test(url))return NextResponse.json({error:"Tracking URL must start with https://."},{status:400});update.tracking_url=url||null;}
  if(typeof input.estimatedDeliveryAt==="string"){const eta=input.estimatedDeliveryAt?new Date(input.estimatedDeliveryAt):null;if(eta && Number.isNaN(eta.getTime()))return NextResponse.json({error:"Invalid estimated delivery date."},{status:400});update.estimated_delivery_at=eta?.toISOString()??null;}
  if(["in_transit","out_for_delivery"].includes(input.status))update.dispatched_at=new Date().toISOString();
  if(input.status==="delivered")update.delivered_at=new Date().toISOString();
  const {data:shipment,error}=await a.admin.from("shipments").update(update).eq("id",current.id).select("id,status").single();
  if(error)return NextResponse.json({error:"Shipment update failed."},{status:503});
  if(current.status!==input.status){
    const description=input.status==="delivered"?"Delivery confirmed: "+String(input.deliveryConfirmation).trim().slice(0,500):typeof input.description==="string"?input.description.trim().slice(0,500)||null:null;
    const {error:eventError}=await a.admin.from("fulfilment_events").insert({seller_order_id:current.seller_order_id,shipment_id:current.id,event_type:input.status,description,location:typeof input.location==="string"?input.location.trim().slice(0,160)||null:null,recorded_by:a.user!.id});
    if(eventError)return NextResponse.json({error:"Shipment changed, but the timeline event failed to save. Please contact support."},{status:503});
    if(input.status==="delivered")await a.admin.from("seller_orders").update({status:"delivered",delivered_at:new Date().toISOString()}).eq("id",current.seller_order_id);
    else if(["in_transit","out_for_delivery"].includes(input.status))await a.admin.from("seller_orders").update({status:"shipped",shipped_at:new Date().toISOString()}).eq("id",current.seller_order_id);
  }
  return NextResponse.json({shipment});
}
