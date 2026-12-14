import { NextResponse } from "next/server";
import { authAdmin } from "@/lib/backend/admin";
import { currentUser, userClient } from "@/lib/backend/server";

/**
 * Hard-deletes the signed-in user's data and account (spec R-PRI-5).
 * Rows are deleted as the user (RLS), then the auth user with service_role.
 */
export async function DELETE(request: Request) {
  const { confirm } = (await request.json().catch(() => ({}))) as { confirm?: string };
  if (confirm !== "DELETE") {
    return NextResponse.json({ error: "Type DELETE to confirm." }, { status: 400 });
  }
  const user = await currentUser().catch(() => null);
  if (!user) return NextResponse.json({ error: "Sign in again to delete your account." }, { status: 401 });

  const db = userClient(user.token);
  for (const table of ["yearbooks", "contributions", "import_sources", "profiles"] as const) {
    const { error } = await db.from(table).delete().eq("owner_id", user.id);
    if (error) {
      console.error("account deletion failed", table, error.code, error.message);
      return NextResponse.json({ error: "We couldn't delete everything. Nothing else was removed; please try again." }, { status: 500 });
    }
  }
  const { error } = await authAdmin().deleteUser({ userId: user.id });
  if (error) {
    console.error("auth user deletion failed", error.code, error.message);
    return NextResponse.json({ error: "Your data was deleted, but we couldn't close the account. Please try again." }, { status: 500 });
  }
  const response = NextResponse.json({ ok: true });
  for (const name of ["amplifygen3.session_token", "__Host-amplifygen3.session_token", "__Secure-amplifygen3.session_token"]) {
    response.cookies.delete(name);
  }
  return response;
}
