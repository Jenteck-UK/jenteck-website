import type { UserLoginEvent, UserSignupEvent, UserValidateEvent } from "@netlify/functions";
import { eq } from "drizzle-orm";
import { db } from "../../db/index.js";
import { blockedEmails } from "../../db/schema.js";

async function denyIfBlocked(event: UserLoginEvent | UserSignupEvent | UserValidateEvent) {
  const email = event.user.email?.trim().toLowerCase();
  if (!email) return;
  const [blocked] = await db.select({ email: blockedEmails.email }).from(blockedEmails).where(eq(blockedEmails.email, email)).limit(1);
  if (blocked) return event.deny();
}

export default {
  userSignup: denyIfBlocked,
  userLogin: denyIfBlocked,
  userValidate: denyIfBlocked,
};
