import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth/session";
import { getStore } from "@/lib/db";
import { z } from "zod";

const patchSchema = z.object({
  notificationId: z.string().min(1),
});

export async function GET() {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  }

  const store = getStore();
  const notifications = await store.listNotificationsForUser(user.uid);
  return NextResponse.json({
    ok: true,
    notifications,
    unreadCount: notifications.filter((n) => !n.read && !n.stopped).length,
  });
}

export async function PATCH(request: Request) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid body." }, { status: 400 });
  }

  const parsed = patchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid notification ID." }, { status: 400 });
  }

  await getStore().markNotificationRead(user.uid, parsed.data.notificationId);
  return NextResponse.json({ ok: true });
}
