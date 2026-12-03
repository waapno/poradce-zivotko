import { describe, expect, it } from "vitest";
import {
  calculate,
  defaultInputs,
  disabilityPension,
  sicknessBreakdown,
} from "./insurance-calc";

describe("insurance calculations", () => {
  it("estimates pension using income, contribution years, and selected year", () => {
    expect(disabilityPension(defaultInputs)).toMatchObject({
      d3: 24245,
      totalYears: 42,
    });

    expect(
      disabilityPension({
        ...defaultInputs,
        parameterYear: 2027,
        insuranceYears: 20,
      }).totalYears,
    ).toBe(50);
  });

  it("applies sickness-benefit waiting days and statutory reductions", () => {
    expect(sicknessBreakdown(defaultInputs)).toMatchObject({
      dailyBase: 1906.85,
      dailyBenefit: 980,
      monthlyBenefit: 29400,
      rate: 0.6,
    });
    expect(sicknessBreakdown(defaultInputs, 14)).toMatchObject({
      dailyBenefit: 0,
      monthlyBenefit: 0,
      rate: 0,
    });
  });

  it("supports the RIXO death-cover method without merging debt cover", () => {
    const rows = calculate({ ...defaultInputs, methodology: "rixo" });

    expect(rows.find((row) => row.key === "death")?.amount).toBe(1100000);
    expect(rows.find((row) => row.key === "deathDebt")?.amount).toBe(3500000);
  });
});
