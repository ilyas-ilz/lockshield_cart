/** Opens WhatsApp with a ready message. */
export const waLink = (phone: string, message = "") => `https://wa.me/${phone.replace(/\D/g, "")}${message ? "?text=" + encodeURIComponent(message) : ""}`;
export const showPhone = (e164: string) => e164.replace(/^\+971(5\d)(\d{3})(\d{4})$/, "+971 $1 $2 $3").replace(/^\+971([2-9])(\d{3})(\d{4})$/, "+971 $1 $2 $3");
