import { NextResponse } from "next/server";
import { createClient } from "../../../../../lib/supabase/server";
import { createAdminClient } from "../../../../../lib/supabase/admin";
export async function GET() {
  const session=await createClient();
  const {data:{user},error}=await session.auth.getUser();
  if(error||!user)return NextResponse.json({error:"Authentication required."},{status:401});
  const admin=createAdminClient();
  const {data:record}=await admin.from("platform_admins").select("id").eq("user_id",user.id).eq("is_active",true).maybeSingle();
  if(!record)return NextResponse.json({error:"Platform administrator access required."},{status:403});
  const {data,error:queryError}=await admin.from("fulfilment_centres").select("id,name").eq("is_active",true).order("name");
  if(queryError)return NextResponse.json({error:"Unable to load hubs."},{status:503});
  return NextResponse.json({centres:data??[]},{headers:{"Cache-Control":"no-store"}});
}
