import { ApiError } from "../../api/errors";
import {
  CUSTOMER_GST_TYPE_VALUES,
  SERVICE_CATEGORY_VALUES,
  TAX_TREATMENT_VALUES,
  type Customer,
  type CustomerGstType,
  type CustomerInput,
  type MasterKind,
  type MasterRecord,
  type Service,
  type ServiceCategory,
  type ServiceInput,
  type TaxRate,
  type TaxRateInput,
  type TaxTreatment,
} from "../../api/masters.schemas";
import type {
  CreateMasterPayload,
  UpdateMasterPayload,
} from "../../hooks/useMasters";

export interface MasterSelectOption {
  readonly value: string;
  readonly label: string;
}

export type MasterFieldType =
  "text" | "email" | "tel" | "number" | "date" | "select";

export interface MasterFieldConfig {
  readonly key: string;
  readonly label: string;
  readonly required?: boolean;
  readonly type?: MasterFieldType;
  readonly options?: readonly MasterSelectOption[];
}

export interface MasterConfig {
  readonly title: string;
  readonly singular: string;
  readonly columns: readonly string[];
  readonly fields: readonly MasterFieldConfig[];
  readonly approvedFieldMessages: Readonly<Record<string, string>>;
}

export type MasterFormValues = Record<string, string>;

export const GST_TYPE_OPTIONS: readonly MasterSelectOption[] = [
  { value: "REGISTERED", label: "Registered" },
  { value: "UNREGISTERED", label: "Unregistered" },
  { value: "COMPOSITION", label: "Composition" },
  { value: "SEZ", label: "SEZ" },
  { value: "EXPORT", label: "Export" },
];

export const CURRENCY_OPTIONS: readonly MasterSelectOption[] = [
  { value: "INR", label: "INR" },
  { value: "USD", label: "USD" },
  { value: "EUR", label: "EUR" },
  { value: "GBP", label: "GBP" },
  { value: "AED", label: "AED" },
];

export const SERVICE_CATEGORY_OPTIONS: readonly MasterSelectOption[] = [
  { value: "SOFTWARE", label: "Software" },
  { value: "AMC", label: "AMC" },
  { value: "SUBSCRIPTION", label: "Subscription" },
  { value: "CONSULTING", label: "Consulting" },
  { value: "OTHER", label: "Other" },
];

export const SERVICE_UNIT_OPTIONS: readonly MasterSelectOption[] = [
  { value: "Each", label: "Each" },
  { value: "Hour", label: "Hour" },
  { value: "Day", label: "Day" },
  { value: "Month", label: "Month" },
  { value: "Year", label: "Year" },
  { value: "Project", label: "Project" },
];

export const TAX_TREATMENT_OPTIONS: readonly MasterSelectOption[] = [
  { value: "TAXABLE", label: "Taxable" },
  { value: "EXEMPT", label: "Exempt" },
  { value: "NIL_RATED", label: "Nil rated" },
  { value: "ZERO_RATED", label: "Zero rated" },
  { value: "NON_GST", label: "Non-GST" },
];

const COUNTRY_NAME_TO_CODE: Readonly<Record<string, string>> = {
  india: "IN",
  "united states": "US",
  "united states of america": "US",
  usa: "US",
  "united kingdom": "GB",
  uk: "GB",
  "united arab emirates": "AE",
  uae: "AE",
  canada: "CA",
  australia: "AU",
  singapore: "SG",
  germany: "DE",
  france: "FR",
  japan: "JP",
  china: "CN",
  nepal: "NP",
  "sri lanka": "LK",
  bangladesh: "BD",
  bhutan: "BT",
  maldives: "MV",
  switzerland: "CH",
  netherlands: "NL",
  italy: "IT",
  spain: "ES",
  "new zealand": "NZ",
  "south africa": "ZA",
  "saudi arabia": "SA",
  qatar: "QA",
  kuwait: "KW",
  oman: "OM",
  bahrain: "BH",
  malaysia: "MY",
  indonesia: "ID",
  thailand: "TH",
};

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DATE_ONLY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const SERVICE_CODE_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_-]*$/;
const SAC_PATTERN = /^\d{4,6}$/;
const TWO_DECIMAL_AMOUNT_PATTERN = /^\d+(?:\.\d{1,2})?$/;
const GSTIN_PATTERN = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;

function fieldsForKind(kind: MasterKind): readonly MasterFieldConfig[] {
  switch (kind) {
    case "customers":
      return [
        { key: "name", label: "Customer name", required: true },
        { key: "contact", label: "Contact person" },
        { key: "email", label: "Email", type: "email" },
        { key: "phone", label: "Phone", type: "tel" },
        { key: "address", label: "Billing address", required: true },
        { key: "country", label: "Country", required: true },
        { key: "state", label: "State", required: true },
        { key: "pin", label: "PIN code" },
        { key: "gstin", label: "GSTIN" },
        {
          key: "gstType",
          label: "GST type",
          required: true,
          type: "select",
          options: GST_TYPE_OPTIONS,
        },
        {
          key: "currency",
          label: "Currency",
          required: true,
          type: "select",
          options: CURRENCY_OPTIONS,
        },
        {
          key: "dueDays",
          label: "Payment due days",
          required: true,
          type: "number",
        },
      ];
    case "services":
      return [
        { key: "code", label: "Service code", required: true },
        { key: "name", label: "Service name", required: true },
        { key: "description", label: "Invoice description", required: true },
        {
          key: "category",
          label: "Service category",
          type: "select",
          options: SERVICE_CATEGORY_OPTIONS,
        },
        { key: "sac", label: "SAC code" },
        {
          key: "unit",
          label: "Unit",
          required: true,
          type: "select",
          options: SERVICE_UNIT_OPTIONS,
        },
        {
          key: "rate",
          label: "Default rate",
          required: true,
          type: "number",
        },
        {
          key: "currency",
          label: "Currency",
          required: true,
          type: "select",
          options: CURRENCY_OPTIONS,
        },
        {
          key: "taxRateId",
          label: "Default tax rate",
          type: "select",
        },
      ];
    case "tax-rates":
      return [
        { key: "name", label: "Tax name", required: true },
        {
          key: "treatment",
          label: "Tax treatment",
          required: true,
          type: "select",
          options: TAX_TREATMENT_OPTIONS,
        },
        {
          key: "gstPercent",
          label: "GST percentage",
          required: true,
          type: "number",
        },
        {
          key: "effectiveFrom",
          label: "Effective from",
          required: true,
          type: "date",
        },
        { key: "effectiveTo", label: "Effective to", type: "date" },
      ];
  }
}

const COMMON_APPROVED_MESSAGES: Readonly<Record<string, string>> = {
  name: "Enter a valid name.",
  contact: "Enter a valid contact name (max 150 characters).",
  email: "Enter a valid email address.",
  phone: "Enter a valid phone number (max 30 characters).",
  address: "Enter a valid billing address.",
  country: "Enter a valid two-letter country code or country name.",
  state: "Enter a valid state.",
  pin: "Enter a valid PIN code.",
  gstin: "Enter a valid 15-character GSTIN.",
  gstType: "Select a valid GST type.",
  currency: "Select a valid 3-letter currency code.",
  dueDays: "Enter payment due days between 0 and 365.",
};

const SERVICE_APPROVED_MESSAGES: Readonly<Record<string, string>> = {
  ...COMMON_APPROVED_MESSAGES,
  code: "Enter a valid service code.",
  description: "Enter a valid invoice description.",
  category: "Select a valid service category.",
  sac: "Enter a valid 4 to 6 digit SAC code.",
  unit: "Select a valid unit.",
  rate: "Enter a valid default rate.",
  taxRateId: "Select a valid tax rate.",
};

const TAX_RATE_APPROVED_MESSAGES: Readonly<Record<string, string>> = {
  ...COMMON_APPROVED_MESSAGES,
  treatment: "Select a valid tax treatment.",
  gstPercent: "Enter a valid GST percentage.",
  effectiveFrom: "Enter a valid effective from date.",
  effectiveTo: "Enter a valid effective to date.",
};

export const MASTER_CONFIGS: Readonly<Record<MasterKind, MasterConfig>> = {
  customers: {
    title: "Customers",
    singular: "Customer",
    columns: ["name", "contact", "email", "gstin", "currency"],
    fields: fieldsForKind("customers"),
    approvedFieldMessages: COMMON_APPROVED_MESSAGES,
  },
  services: {
    title: "Services",
    singular: "Service",
    columns: ["code", "name", "sac", "unit", "rate", "taxRateId"],
    fields: fieldsForKind("services"),
    approvedFieldMessages: SERVICE_APPROVED_MESSAGES,
  },
  "tax-rates": {
    title: "Tax Rates",
    singular: "Tax rate",
    columns: [
      "name",
      "treatment",
      "gstPercent",
      "effectiveFrom",
      "effectiveTo",
    ],
    fields: fieldsForKind("tax-rates"),
    approvedFieldMessages: TAX_RATE_APPROVED_MESSAGES,
  },
};

function trimOrNull(value: string | undefined): string | null {
  const trimmed = (value ?? "").trim();
  return trimmed === "" ? null : trimmed;
}

function requireValue(value: string | undefined, field: string): string {
  const trimmed = (value ?? "").trim();

  if (!trimmed) {
    throw new Error(`Missing required field: ${field}.`);
  }

  return trimmed;
}

function requireEnumValue<T extends string>(
  value: string | undefined,
  allowed: readonly T[],
  field: string,
): T {
  const match = allowed.find((item) => item === value);

  if (!match) {
    throw new Error(`Invalid ${field}.`);
  }

  return match;
}

export function normalizeCountryCode(raw: string | undefined): string | null {
  const trimmed = (raw ?? "").trim();

  if (!trimmed) {
    return null;
  }

  if (/^[A-Za-z]{2}$/.test(trimmed)) {
    return trimmed.toUpperCase();
  }

  return COUNTRY_NAME_TO_CODE[trimmed.toLowerCase()] ?? null;
}

export function formatDecimalForInput(value: string): string {
  if (!value.includes(".")) {
    return value;
  }

  const [integerPart, fractionPart = ""] = value.split(".");
  const trimmedFraction = fractionPart.slice(0, 2).replace(/0+$/, "");

  return trimmedFraction ? `${integerPart}.${trimmedFraction}` : integerPart;
}

function isValidDateOnly(value: string): boolean {
  if (!DATE_ONLY_PATTERN.test(value)) {
    return false;
  }

  const date = new Date(`${value}T00:00:00Z`);

  return (
    !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
  );
}

export function validateMasterForm(
  kind: MasterKind,
  values: MasterFormValues,
): Record<string, string> {
  const errors: Record<string, string> = {};
  const config = MASTER_CONFIGS[kind];

  for (const field of config.fields) {
    const value = (values[field.key] ?? "").trim();

    if (field.required && !value) {
      errors[field.key] = "This field is required.";
      continue;
    }

    if (!value) {
      continue;
    }

    if (field.type === "email" && !EMAIL_PATTERN.test(value)) {
      errors[field.key] = "Enter a valid email address.";
    }

    if (field.type === "date" && !isValidDateOnly(value)) {
      errors[field.key] = "Enter a valid date (YYYY-MM-DD).";
    }
  }

  if (kind === "customers") {
    const country = normalizeCountryCode(values.country);
    if (!country) {
      errors.country =
        "Enter a two-letter country code or country name (e.g. IN or India).";
    }

    const gstin = (values.gstin ?? "").trim().toUpperCase();
    if (gstin && !GSTIN_PATTERN.test(gstin)) {
      errors.gstin = "Enter a valid 15-character GSTIN.";
    }

    const gstType = values.gstType ?? "";
    if (["REGISTERED", "COMPOSITION", "SEZ"].includes(gstType) && !gstin) {
      errors.gstin = "GSTIN is required for this GST type.";
    }

    const pin = (values.pin ?? "").trim();
    if (pin && country === "IN" && !/^\d{6}$/.test(pin)) {
      errors.pin = "Enter a valid six-digit Indian PIN code.";
    } else if (pin && pin.length > 16) {
      errors.pin = "PIN code must be 16 characters or fewer.";
    }

    const dueDays = (values.dueDays ?? "").trim();
    if (dueDays) {
      const dueDaysNumber = Number(dueDays);
      if (
        !/^\d+$/.test(dueDays) ||
        !Number.isInteger(dueDaysNumber) ||
        dueDaysNumber < 0 ||
        dueDaysNumber > 365
      ) {
        errors.dueDays = "Enter whole days between 0 and 365.";
      }
    }
  }

  if (kind === "services") {
    const code = (values.code ?? "").trim();
    if (code && (code.length > 40 || !SERVICE_CODE_PATTERN.test(code))) {
      errors.code = "Enter a valid service code (max 40 characters).";
    }

    const sac = (values.sac ?? "").trim();
    if (sac && !SAC_PATTERN.test(sac)) {
      errors.sac = "Enter a 4 to 6 digit SAC code.";
    }

    const rate = (values.rate ?? "").trim();
    if (
      rate &&
      (!TWO_DECIMAL_AMOUNT_PATTERN.test(rate) || rate.split(".")[0].length > 14)
    ) {
      errors.rate =
        "Enter a non-negative rate with at most two decimal places.";
    }
  }

  if (kind === "tax-rates") {
    const treatment = values.treatment ?? "";
    const gstPercent = (values.gstPercent ?? "").trim();
    const rate = Number(gstPercent);

    if (
      gstPercent &&
      (!TWO_DECIMAL_AMOUNT_PATTERN.test(gstPercent) ||
        !Number.isFinite(rate) ||
        rate > 100)
    ) {
      errors.gstPercent =
        "Enter a GST percentage between 0 and 100 with at most two decimal places.";
    }

    if (
      treatment &&
      treatment !== "TAXABLE" &&
      gstPercent &&
      (errors.gstPercent === undefined || rate !== 0)
    ) {
      errors.gstPercent = "Non-taxable classifications must use 0%.";
    }

    const effectiveFrom = (values.effectiveFrom ?? "").trim();
    const effectiveTo = (values.effectiveTo ?? "").trim();
    if (effectiveFrom && effectiveTo && effectiveTo < effectiveFrom) {
      errors.effectiveTo = "End date must not precede start date.";
    }
  }

  return errors;
}

export function buildCustomerInput(values: MasterFormValues): CustomerInput {
  const gstType = requireEnumValue(
    values.gstType,
    CUSTOMER_GST_TYPE_VALUES,
    "gstType",
  ) as CustomerGstType;
  const country = normalizeCountryCode(values.country);

  if (!country) {
    throw new Error("Invalid country code.");
  }

  return {
    name: requireValue(values.name, "name"),
    contact: trimOrNull(values.contact),
    email: trimOrNull(values.email),
    phone: trimOrNull(values.phone),
    address: requireValue(values.address, "address"),
    country,
    state: requireValue(values.state, "state"),
    pin: trimOrNull(values.pin),
    gstin: trimOrNull(values.gstin)?.toUpperCase() ?? null,
    gstType,
    currency: requireValue(values.currency, "currency").toUpperCase(),
    dueDays: Number(requireValue(values.dueDays, "dueDays")),
  };
}

export function buildServiceInput(values: MasterFormValues): ServiceInput {
  const category = trimOrNull(values.category);
  const taxRateId = trimOrNull(values.taxRateId);

  return {
    code: requireValue(values.code, "code").toUpperCase(),
    name: requireValue(values.name, "name"),
    description: requireValue(values.description, "description"),
    category: category
      ? (requireEnumValue(
          category,
          SERVICE_CATEGORY_VALUES,
          "category",
        ) as ServiceCategory)
      : null,
    sac: trimOrNull(values.sac),
    unit: requireValue(values.unit, "unit"),
    rate: requireValue(values.rate, "rate"),
    currency: requireValue(values.currency, "currency").toUpperCase(),
    taxRateId,
  };
}

export function buildTaxRateInput(values: MasterFormValues): TaxRateInput {
  const treatment = requireEnumValue(
    values.treatment,
    TAX_TREATMENT_VALUES,
    "treatment",
  ) as TaxTreatment;

  return {
    name: requireValue(values.name, "name"),
    treatment,
    gstPercent: requireValue(values.gstPercent, "gstPercent"),
    effectiveFrom: requireValue(values.effectiveFrom, "effectiveFrom"),
    effectiveTo: trimOrNull(values.effectiveTo),
  };
}

export function buildMasterPayload(
  kind: MasterKind,
  values: MasterFormValues,
): CreateMasterPayload {
  switch (kind) {
    case "customers":
      return { kind, input: buildCustomerInput(values) };
    case "services":
      return { kind, input: buildServiceInput(values) };
    case "tax-rates":
      return { kind, input: buildTaxRateInput(values) };
  }
}

export function withMasterId(
  payload: CreateMasterPayload,
  id: string,
): UpdateMasterPayload {
  switch (payload.kind) {
    case "customers":
      return { ...payload, id };
    case "services":
      return { ...payload, id };
    case "tax-rates":
      return { ...payload, id };
  }
}

export function recordToFormValues(
  kind: MasterKind,
  record: MasterRecord,
): MasterFormValues {
  if (kind === "customers") {
    const customer = record as Customer;

    return {
      name: customer.name,
      contact: customer.contact ?? "",
      email: customer.email ?? "",
      phone: customer.phone ?? "",
      address: customer.address,
      country: customer.country,
      state: customer.state,
      pin: customer.pin ?? "",
      gstin: customer.gstin ?? "",
      gstType: customer.gstType,
      currency: customer.currency,
      dueDays: String(customer.dueDays),
    };
  }

  if (kind === "services") {
    const service = record as Service;

    return {
      code: service.code,
      name: service.name,
      description: service.description,
      category: service.category ?? "",
      sac: service.sac ?? "",
      unit: service.unit,
      rate: formatDecimalForInput(service.rate),
      currency: service.currency,
      taxRateId: service.taxRateId ?? "",
    };
  }

  const taxRate = record as TaxRate;

  return {
    name: taxRate.name,
    treatment: taxRate.treatment,
    gstPercent: formatDecimalForInput(taxRate.gstPercent),
    effectiveFrom: taxRate.effectiveFrom,
    effectiveTo: taxRate.effectiveTo ?? "",
  };
}

export function formatMasterCell(
  kind: MasterKind,
  fieldKey: string,
  record: MasterRecord,
  taxRateNameById: ReadonlyMap<string, string>,
): string {
  const raw = (record as unknown as Record<string, unknown>)[fieldKey];

  if (raw === null || raw === undefined || raw === "") {
    return "—";
  }

  if (fieldKey === "taxRateId") {
    const id = String(raw);
    return taxRateNameById.get(id) ?? id;
  }

  if (fieldKey === "rate" || fieldKey === "gstPercent") {
    return formatDecimalForInput(String(raw));
  }

  const config = MASTER_CONFIGS[kind];
  const field = config.fields.find((item) => item.key === fieldKey);
  const option = field?.options?.find((item) => item.value === String(raw));

  return option?.label ?? String(raw);
}

export function fieldLabel(kind: MasterKind, fieldKey: string): string {
  if (fieldKey === "taxRateId") {
    return "Default tax rate";
  }

  return (
    MASTER_CONFIGS[kind].fields.find((item) => item.key === fieldKey)?.label ??
    fieldKey
  );
}

export function getMasterErrorMessage(
  error: unknown,
  kind: MasterKind,
): string {
  if (!(error instanceof ApiError)) {
    return "Something went wrong. Please try again.";
  }

  if (error.kind === "http" && error.status === 409) {
    if (error.code === "DUPLICATE_RECORD") {
      return "A record with this name or code already exists.";
    }

    if (kind === "tax-rates") {
      return "This tax rate cannot be changed while an active service uses it, or the record changed. Refresh and try again.";
    }

    return "The record changed or conflicts with existing data. Refresh and try again.";
  }

  return error.message;
}

export function isCancelledMasterError(error: unknown): boolean {
  return error instanceof ApiError && error.kind === "cancelled";
}
