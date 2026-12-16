export type SellerVariantInput = {
  id?: string;
  size: string;
  colour: string;
  priceCents: number | null;
  stock: number;
};

export type SellerProductInput = {
  storeId: string;
  name: string;
  description: string | null;
  categoryId: string | null;
  pricingMode: "fixed" | "on_request";
  currency: "USD" | "BWP";
  priceCents: number | null;
  compareAtPriceCents: number | null;
  variants: SellerVariantInput[];
};

type ParseResult =
  | { success: true; data: SellerProductInput }
  | { success: false; error: string };

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function optionalText(value: unknown, maxLength: number): string | null | undefined {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value !== "string") return undefined;
  const text = value.trim();
  return text.length <= maxLength ? text : undefined;
}

function optionalPositiveInteger(value: unknown): number | null | undefined {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value <= 0 || value > 2_147_483_647) return undefined;
  return value;
}

export function parseSellerProductInput(value: unknown): ParseResult {
  if (!isRecord(value)) return { success: false, error: "A JSON object is required." };

  const storeId = value.storeId;
  if (typeof storeId !== "string" || !UUID_PATTERN.test(storeId)) {
    return { success: false, error: "A valid storeId is required." };
  }

  const name = optionalText(value.name, 120);
  if (name === undefined || name === null || name.length < 2) {
    return { success: false, error: "Product name must contain 2–120 characters." };
  }

  const description = optionalText(value.description, 5000);
  if (description === undefined) {
    return { success: false, error: "Product description must be 5000 characters or fewer." };
  }

  const categoryId = value.categoryId === null || value.categoryId === undefined || value.categoryId === ""
    ? null
    : typeof value.categoryId === "string" && UUID_PATTERN.test(value.categoryId)
      ? value.categoryId
      : undefined;
  if (categoryId === undefined) return { success: false, error: "Category ID is invalid." };

  if (value.pricingMode !== "fixed" && value.pricingMode !== "on_request") {
    return { success: false, error: "Pricing mode must be fixed or on_request." };
  }
  if (value.currency !== "USD" && value.currency !== "BWP") {
    return { success: false, error: "Currency must be USD or BWP." };
  }

  const priceCents = optionalPositiveInteger(value.priceCents);
  const compareAtPriceCents = optionalPositiveInteger(value.compareAtPriceCents);
  if (priceCents === undefined || compareAtPriceCents === undefined) {
    return { success: false, error: "Prices must be positive whole-number amounts in minor currency units." };
  }
  if (value.pricingMode === "fixed" && priceCents === null) {
    return { success: false, error: "Fixed-price products require a confirmed positive price." };
  }
  if (value.pricingMode === "on_request" && (priceCents !== null || compareAtPriceCents !== null)) {
    return { success: false, error: "Price-on-request products must not contain a public price." };
  }
  if (compareAtPriceCents !== null && priceCents !== null && compareAtPriceCents <= priceCents) {
    return { success: false, error: "Compare-at price must be greater than the product price." };
  }

  if (!Array.isArray(value.variants) || value.variants.length < 1 || value.variants.length > 50) {
    return { success: false, error: "Provide between 1 and 50 explicit size/colour variants." };
  }

  const variants: SellerVariantInput[] = [];
  const combinations = new Set<string>();
  for (const candidate of value.variants) {
    if (!isRecord(candidate)) return { success: false, error: "Each variant must be a JSON object." };

    const id = candidate.id;
    if (id !== undefined && (typeof id !== "string" || !UUID_PATTERN.test(id))) {
      return { success: false, error: "Variant ID is invalid." };
    }

    const size = optionalText(candidate.size, 40);
    const colour = optionalText(candidate.colour, 40);
    if (size === undefined || size === null || size.length === 0 || colour === undefined || colour === null || colour.length === 0) {
      return { success: false, error: "Every variant needs an explicit size and colour." };
    }

    const key = `${size.toLocaleLowerCase("en")}|${colour.toLocaleLowerCase("en")}`;
    if (combinations.has(key)) return { success: false, error: "Variant size and colour combinations must be unique." };
    combinations.add(key);

    const stock = candidate.stock;
    if (typeof stock !== "number" || !Number.isSafeInteger(stock) || stock < 0 || stock > 1_000_000) {
      return { success: false, error: "Stock must be a whole number between 0 and 1000000." };
    }

    const variantPriceCents = optionalPositiveInteger(candidate.priceCents);
    if (variantPriceCents === undefined) {
      return { success: false, error: "Variant price overrides must be positive whole-number amounts." };
    }
    if (value.pricingMode === "on_request" && variantPriceCents !== null) {
      return { success: false, error: "Price-on-request variants cannot contain a price." };
    }

    variants.push({
      ...(typeof id === "string" ? { id } : {}),
      size,
      colour,
      priceCents: variantPriceCents,
      stock,
    });
  }

  return {
    success: true,
    data: {
      storeId,
      name,
      description,
      categoryId,
      pricingMode: value.pricingMode,
      currency: value.currency,
      priceCents,
      compareAtPriceCents,
      variants,
    },
  };
}

export function toSellerProductRpcPayload(input: SellerProductInput) {
  return {
    product: {
      name: input.name,
      description: input.description,
      category_id: input.categoryId,
      pricing_mode: input.pricingMode,
      currency: input.currency,
      price_cents: input.priceCents,
      compare_at_price_cents: input.compareAtPriceCents,
    },
    variants: input.variants.map((variant) => ({
      ...(variant.id ? { id: variant.id } : {}),
      size: variant.size,
      colour: variant.colour,
      price_cents: variant.priceCents,
      stock: variant.stock,
    })),
  };
}
