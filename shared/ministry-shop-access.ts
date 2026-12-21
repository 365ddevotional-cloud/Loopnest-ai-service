const shopOwnerEmails = new Set(["365ddevotional@gmail.com", "smefas37@gmail.com"]);

export function isMinistryShopAdminEmail(email: string | null | undefined): boolean {
  return typeof email === "string" && shopOwnerEmails.has(email.trim().toLowerCase());
}

