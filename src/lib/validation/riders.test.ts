import { describe, expect, it } from "vitest";
import { bikeSchema, riderSchema } from "./riders";

const rider = {
  name: "Moses Kasule",
  phone: "0772 123 456",
  altPhone: "",
  nextOfKinName: "",
  nextOfKinPhone: "",
  stage: "Kireka stage",
  notes: "",
  nin: "",
};

describe("riderSchema", () => {
  it("normalises phones and blanks", () => {
    const r = riderSchema.parse(rider);
    expect(r.phone).toBe("256772123456");
    expect(r.altPhone).toBeNull();
    expect(r.nin).toBeNull();
    expect(r.stage).toBe("Kireka stage");
  });

  it("uppercases a valid NIN and rejects a bad one", () => {
    expect(riderSchema.parse({ ...rider, nin: "cm90012345abcd" }).nin).toBe("CM90012345ABCD");
    expect(riderSchema.safeParse({ ...rider, nin: "CM123" }).success).toBe(false);
  });

  it("requires name and a valid phone", () => {
    expect(riderSchema.safeParse({ ...rider, name: "M" }).success).toBe(false);
    expect(riderSchema.safeParse({ ...rider, phone: "123" }).success).toBe(false);
    expect(riderSchema.safeParse({ ...rider, nextOfKinPhone: "abc" }).success).toBe(false);
  });
});

describe("bikeSchema", () => {
  const bike = {
    plate: "uek 123a",
    category: "motorcycle",
    make: "Bajaj",
    model: "Boxer",
    colour: "",
    chassisNo: "",
    engineNo: "",
    ownerName: "",
    ownerPhone: "",
  };

  it("accepts a normal bike", () => {
    const b = bikeSchema.parse(bike);
    expect(b.make).toBe("Bajaj");
    expect(b.colour).toBeNull();
  });

  it("rejects a bad plate", () => {
    expect(bikeSchema.safeParse({ ...bike, plate: "hello" }).success).toBe(false);
  });
});
