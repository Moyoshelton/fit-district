import { createAdminClient } from "../../../../lib/supabase/admin";
import { createClient } from "../../../../lib/supabase/server";
const METHODS = ["hub_delivery","seller_direct","hub_pickup"] as const;
const STATUSES = ["pending","label_created","awaiting_collection","collected_from_seller","received_at_hub","verified_at_hub","ready_for_collection","in_transit","out_for_delivery","delivered","failed","returned","collected"] as const;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
async function requireAdmin() {
 const session=await createClient(); const {data:{user},error}=await session.auth.getUser();
 if(error||!user) return {response:Response.json({error:"Authentication required."},{status:401})};
 const admin=createAdminClient(); const {data}=await admin.from("platform_admins").select("id").eq("user_id",user.id).eq("is_active",true).maybeSingle();
 if(!data) return {response:Response.json({error:"Platform administrator access required."},{status:403})};
 const {data:permission}=await admin.from("admin_user_permissions").select("admin_permissions!inner(permission_key)").eq("admin_id",data.id).eq("admin_permissions.permission_key","orders.manage").maybeSingle();
 if(!permission) return {response:Response.json({error:"The orders.manage permission is required to operate logistics."},{status:403})};
 return {user,admin};
}
export async function GET() {
 const access=await requireAdmin(); if(access.response)return access.response;
 const {data,error}=await access.admin.from("shipments").select("id,seller_order_id,carrier_name,tracking_number,tracking_url,status,dispatch_address,delivery_address,dispatched_at,estimated_delivery_at,delivered_at,delivery_method,package_reference,courier_contact,delivery_notes,pickup_ready_at,collected_at,created_at,seller_orders!inner(seller_order_number,store_id,orders!inner(order_number,shipping_address)),shipment_events(id,status,public_note,location,created_at)").order("created_at",{ascending:false}).limit(300);
 if(error)return Response.json({error:"Unable to load logistics shipments."},{status:503});
 const {data:openOrders,error:openError}=await access.admin.from("seller_orders").select("id,seller_order_number,status").order("created_at",{ascending:false}).limit(300);
 if(openError)return Response.json({error:"Unable to load seller orders for shipment creation."},{status:503});
 const {data:existing}=await access.admin.from("shipments").select("seller_order_id");
 const used=new Set((existing??[]).map((row)=>row.seller_order_id));
 const available=(openOrders??[]).filter((row)=>!used.has(row.id)&&!["cancelled","delivered","returned"].includes(row.status)).map((row)=>({id:row.id,sellerOrderNumber:row.seller_order_number,status:row.status}));
 return Response.json({shipments:data??[],availableSellerOrders:available});
}
export async function POST(request:Request) {
 const access=await requireAdmin(); if(access.response)return access.response;
 let body:unknown; try{const raw=await request.text();if(raw.length>4096)return Response.json({error:"Request too large."},{status:413});body=JSON.parse(raw);}catch{return Response.json({error:"A valid JSON body is required."},{status:400});}
 if(!body||typeof body!=="object"||Array.isArray(body))return Response.json({error:"A JSON object is required."},{status:400});
 const input=body as {sellerOrderId?:unknown;deliveryMethod?:unknown};
 if(typeof input.sellerOrderId!=="string"||!UUID.test(input.sellerOrderId)||!METHODS.includes(input.deliveryMethod as typeof METHODS[number]))return Response.json({error:"A valid seller order and delivery method are required."},{status:400});
 const {data:so,error:soError}=await access.admin.from("seller_orders").select("id,orders!inner(shipping_address)").eq("id",input.sellerOrderId).maybeSingle();
 if(soError||!so)return Response.json({error:"Seller order not found."},{status:404});
 const {data:existing}=await access.admin.from("shipments").select("id").eq("seller_order_id",input.sellerOrderId).maybeSingle();
 if(existing)return Response.json({error:"A shipment already exists for this seller order."},{status:409});
 const order=Array.isArray(so.orders)?so.orders[0]:so.orders; const method=input.deliveryMethod as typeof METHODS[number];
 const initial=method==="seller_direct"?"awaiting_collection":"pending";
 const reference="FD-"+Date.now().toString(36).toUpperCase();
 const {data:shipment,error}=await access.admin.from("shipments").insert({seller_order_id:so.id,delivery_method:method,package_reference:reference,status:initial,delivery_address:order.shipping_address}).select("id,seller_order_id,delivery_method,package_reference,status,delivery_address,created_at").single();
 if(error||!shipment)return Response.json({error:"Unable to create shipment."},{status:503});
 const {error:eventError}=await access.admin.from("shipment_events").insert({shipment_id:shipment.id,status:initial,public_note:"Your delivery has been arranged.",created_by:access.user.id});
 if(eventError){await access.admin.from("shipments").delete().eq("id",shipment.id);return Response.json({error:"Unable to initialise shipment tracking. Please retry."},{status:503});}
 return Response.json({shipment},{status:201});
}
export async function PATCH(request:Request) {
 const access=await requireAdmin(); if(access.response)return access.response;
 let body:unknown;try{const raw=await request.text();if(raw.length>4096)return Response.json({error:"Request too large."},{status:413});body=JSON.parse(raw);}catch{return Response.json({error:"A valid JSON body is required."},{status:400});}
 if(!body||typeof body!=="object"||Array.isArray(body))return Response.json({error:"A JSON object is required."},{status:400});
 const input=body as Record<string,unknown>;
 if(typeof input.shipmentId!=="string"||!UUID.test(input.shipmentId)||!STATUSES.includes(input.status as typeof STATUSES[number]))return Response.json({error:"A valid shipment and tracking status are required."},{status:400});
 const {data:current,error:readError}=await access.admin.from("shipments").select("id,status,delivery_method").eq("id",input.shipmentId).maybeSingle();
 if(readError||!current)return Response.json({error:"Shipment not found."},{status:404});
 const next=input.status as typeof STATUSES[number];
 const transitions:Record<string,Record<string,string[]>>={
 hub_delivery:{pending:["label_created","awaiting_collection","failed"],label_created:["awaiting_collection","failed"],awaiting_collection:["collected_from_seller","failed"],collected_from_seller:["received_at_hub","failed"],received_at_hub:["verified_at_hub","returned"],verified_at_hub:["in_transit","returned"],in_transit:["out_for_delivery","delivered","failed","returned"],out_for_delivery:["delivered","failed","returned"],failed:["awaiting_collection","in_transit","returned"]},
 seller_direct:{awaiting_collection:["collected_from_seller","in_transit","failed"],collected_from_seller:["in_transit","failed"],in_transit:["out_for_delivery","delivered","failed","returned"],out_for_delivery:["delivered","failed","returned"],failed:["awaiting_collection","in_transit","returned"]},
 hub_pickup:{pending:["received_at_hub","failed"],received_at_hub:["verified_at_hub","returned"],verified_at_hub:["ready_for_collection","returned"],ready_for_collection:["collected","returned"],failed:["received_at_hub","returned"]}
 };
 if(!transitions[current.delivery_method]?.[current.status]?.includes(next))return Response.json({error:"Invalid "+current.delivery_method.replace(/_/g," ")+" transition from "+current.status+" to "+next+"."},{status:409});
 const patch:Record<string,unknown>={status:next,updated_at:new Date().toISOString()};
 if(typeof input.carrierName==="string")patch.carrier_name=input.carrierName.trim().slice(0,120)||null;
 if(typeof input.trackingNumber==="string")patch.tracking_number=input.trackingNumber.trim().slice(0,120)||null;
 if(typeof input.estimatedDeliveryAt==="string"&&!Number.isNaN(Date.parse(input.estimatedDeliveryAt)))patch.estimated_delivery_at=input.estimatedDeliveryAt;
 if(next==="in_transit")patch.dispatched_at=new Date().toISOString();
 if(next==="delivered"){patch.delivered_at=new Date().toISOString();patch.delivered_by=access.user.id;if(typeof input.recipientName==="string")patch.recipient_name=input.recipientName.trim().slice(0,120);}
 if(next==="ready_for_collection")patch.pickup_ready_at=new Date().toISOString();
 if(next==="collected")patch.collected_at=new Date().toISOString();
 const {data:shipment,error}=await access.admin.from("shipments").update(patch).eq("id",current.id).eq("status",current.status).select("id,status,delivery_method,carrier_name,tracking_number,estimated_delivery_at,delivered_at,pickup_ready_at,collected_at").maybeSingle();
 if(error||!shipment)return Response.json({error:"Shipment update conflicted or could not be saved."},{status:409});
 const {error:eventError}=await access.admin.from("shipment_events").insert({shipment_id:current.id,status:next,public_note:typeof input.publicNote==="string"?input.publicNote.trim().slice(0,240)||null:null,location:typeof input.location==="string"?input.location.trim().slice(0,160)||null:null,created_by:access.user.id});
 if(eventError)return Response.json({error:"Status saved but tracking event failed. Contact support."},{status:503});
 return Response.json({shipment});
}
