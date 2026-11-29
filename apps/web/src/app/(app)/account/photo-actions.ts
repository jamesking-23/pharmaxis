"use server";
import { callRpc, done, fail, type ActionState } from "@/lib/actions";
import { requireContext } from "@/lib/session";

/** Records a newly uploaded photo (or removes it with `path = null`). Permission is enforced in the database. */
export async function setProfilePhoto(userId: string, path: string | null): Promise<ActionState> {
  await requireContext();
  const res = await callRpc("set_profile_photo", { p_user: userId, p_path: path });
  return res.error ? fail(res.error) : done(path ? "Photo updated" : "Photo removed", ["/", "/staff", "/account"]);
}
