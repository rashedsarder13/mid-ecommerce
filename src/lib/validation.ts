import type { DeliveryArea } from "@/lib/delivery";

export function isValidBangladeshPhone(raw: string): boolean {
  return /^01[3-9]\d{8}$/.test(raw.trim());
}

export type PhoneInputResult = { value: string; error?: string };

// Keeps only digits, drops a pasted +880/880 country code, keeps the "01" prefix and caps at 11 digits.
// `error` explains anything that was rejected so the field can tell the shopper why.
export function sanitizeBangladeshPhoneInput(raw: string, previous = ""): PhoneInputResult {
  let digits = raw.replace(/\D/g, "");
  if (digits.startsWith("880")) digits = digits.slice(2);
  if (!/^(?:0|01\d*)?$/.test(digits)) {
    return { value: previous, error: "Phone number must start with 01." };
  }
  if (digits.length > 11) {
    return { value: previous.length === 11 ? previous : digits.slice(0, 11), error: "Phone number can't be more than 11 digits." };
  }
  // A pasted number like "+880 1712-345678" is cleaned silently; a typed letter or symbol is flagged.
  const pastedFormattedNumber = raw.length - previous.length > 1 && /^[\d\s+()-]*$/.test(raw);
  if (/\D/.test(raw) && !pastedFormattedNumber) {
    return { value: digits, error: "Only numbers (0-9) are allowed." };
  }
  return { value: digits };
}

export type CheckoutFormValues = {
  fullName: string;
  phone: string;
  area: DeliveryArea | "";
  address: string;
  remarks: string;
};

export type CheckoutFormErrors = Partial<Record<keyof CheckoutFormValues, string>>;

export function validateCheckoutForm(values: CheckoutFormValues): CheckoutFormErrors {
  const errors: CheckoutFormErrors = {};

  if (!values.fullName.trim() || values.fullName.trim().length < 2) {
    errors.fullName = "Please enter your full name.";
  }
  if (!values.phone.trim()) {
    errors.phone = "Phone number is required.";
  } else if (!isValidBangladeshPhone(values.phone)) {
    errors.phone = "Enter a valid 11-digit mobile number, e.g. 01712345678.";
  }
  if (!values.area) {
    errors.area = "Please choose a delivery area.";
  }
  if (!values.address.trim() || values.address.trim().length < 5) {
    errors.address = "Please enter your complete shipping address.";
  }

  return errors;
}
