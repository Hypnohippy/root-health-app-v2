import { organisationAdminErrorResponse, requireOrganisationAdmin } from "../../../../lib/organisationAdminServerAuth";

export const runtime = "nodejs";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const text = (value, limit = 160) => typeof value === "string" ? value.trim().slice(0, limit) : "";

export async function POST(request) {
  try {
    const body = await request.json();
    const organisationId = text(body?.organisation_id, 64);
    const access = await requireOrganisationAdmin({ request, organisationId });
    const name = text(body?.name, 160);
    const email = text(body?.email, 254).toLowerCase();
    const employeeId = text(body?.employee_reference_id, 120);
    const jobTitle = text(body?.job_title, 160);
    const location = text(body?.location, 160);
    const unitId = text(body?.organisation_unit_id, 64);

    if (name.length < 2 || !unitId || !UUID.test(unitId) || (email && !EMAIL.test(email))) {
      return Response.json({ error: "Enter a name and a valid organisational unit. Check the email address if supplied." }, { status: 400 });
    }
    if (!employeeId && !email) {
      return Response.json({ error: "Enter a staff reference or business email so Root can identify this employee safely." }, { status: 400 });
    }

    const { data: unit, error: unitError } = await access.supabase.from("organisation_units")
      .select("id").eq("organisation_id", organisationId).eq("id", unitId).eq("active", true).maybeSingle();
    if (unitError || !unit) return Response.json({ error: "This organisational unit is not available." }, { status: 400 });

    // Never silently change, merge or create a login for an existing person.
    if (email) {
      const match = await access.supabase.from("organisation_people").select("id")
        .eq("organisation_id", organisationId).ilike("business_email", email).limit(1);
      if (match.error) throw match.error;
      if (match.data?.length) return Response.json({ error: "A person with this business email already exists. Review the existing record." }, { status: 409 });
    }
    if (employeeId) {
      const match = await access.supabase.from("organisation_people").select("id")
        .eq("organisation_id", organisationId).eq("employee_reference_id", employeeId).limit(1);
      if (match.error) throw match.error;
      if (match.data?.length) return Response.json({ error: "This staff reference already exists. Review the existing record." }, { status: 409 });
    }

    const { data, error } = await access.supabase.from("organisation_people").insert({
      organisation_id: organisationId,
      organisation_unit_id: unitId,
      name,
      business_email: email || null,
      employee_reference_id: employeeId || null,
      job_title: jobTitle || null,
      location: location || null,
      workforce_status: "active",
      source: "manual",
      created_by: access.user.id,
      updated_by: access.user.id,
    }).select("id, name, business_email, employee_reference_id, organisation_unit_id").single();

    if (error) {
      if (error.code === "23505") return Response.json({ error: "An employee with this email or staff reference already exists." }, { status: 409 });
      throw error;
    }
    // A roster entry is not an account, enrolment or invitation.
    return Response.json({ ok: true, person: data, invitation_sent: false, account_created: false }, { status: 201 });
  } catch (error) {
    return organisationAdminErrorResponse(error);
  }
}
