import { describe, expect, it } from "vitest";
import { parseExpiry, parseStockList, STOCK_TEMPLATE_CSV } from "../src";

describe("stock list import", () => {
  it("reads the template: packs, prices and stock converted to base units", () => {
    const { rows, errors } = parseStockList(STOCK_TEMPLATE_CSV);
    expect(errors).toEqual([]);
    expect(rows).toHaveLength(4);
    const panadol = rows[0]!;
    expect(panadol.units.map((u) => [u.name, u.factor])).toEqual([["Strip", 10], ["Box", 100]]);
    expect(panadol.stock).toMatchObject({ qty_base: 500, unit_cost_base: 150, expiry_date: "2027-06-30" });
    expect(rows[1]!.prescription_class).toBe("prescription_only");
    expect(rows[1]!.stock!.qty_base).toBe(300);
    expect(rows[3]!.base_unit).toBe("bottle");
  });
  it("matches loose headers and explains problems per row", () => {
    const csv = "Item,Unit Price,Qty,Batch No,Exp,Category\nVit C,500,10,B1,06/2027,Vitamins\nZinc,abc,,,,Vitamins\nIron,300,4,,,Vitamins\nFolic,100,,,,";
    const { rows, errors } = parseStockList(csv);
    expect(rows[0]!.stock!.expiry_date).toBe("2027-06-30");
    expect(errors.join(" ")).toMatch(/Row 3 \(Zinc\): price/);
    expect(errors.join(" ")).toMatch(/Row 4 \(Iron\): batch number/);
    expect(errors.join(" ")).toMatch(/Row 5 \(Folic\): category is empty/);
    expect(parseStockList("Item,Unit Price\nVit C,500").errors[0]).toMatch(/Category/);
    expect(parseExpiry("30/06/2027")).toBe("2027-06-30");
    expect(parseExpiry("junk")).toBe("invalid");
  });
});
