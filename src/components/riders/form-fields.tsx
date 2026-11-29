"use client";

import { Field } from "@/components/ui/field";
import { Select } from "@/components/ui/select";
import { formatPhone } from "@/lib/auth/identity";
import { COMMON_MAKES } from "@/lib/validation/riders";
import { VEHICLE_CATEGORIES, VEHICLE_LABELS, type Customer, type Motorcycle } from "@/types/models";

type Errors = Record<string, string>;

/** Rider inputs. Field names match `riderSchema`. */
export function RiderFields({
  errors,
  defaults,
  showNin,
  ninDefault,
}: {
  errors: Errors;
  defaults?: Customer | null;
  /** Staff can enter a NIN when registering; only admins/managers see it later. */
  showNin: boolean;
  ninDefault?: string | null;
}) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field
        label="Rider's full name"
        name="name"
        required
        autoComplete="off"
        defaultValue={defaults?.name}
        error={errors.name}
      />
      <Field
        label="Phone number"
        name="phone"
        type="tel"
        inputMode="tel"
        required
        placeholder="07XX XXX XXX"
        autoComplete="off"
        defaultValue={formatPhone(defaults?.phone)}
        error={errors.phone}
      />
      <Field
        label="Second phone"
        name="altPhone"
        type="tel"
        inputMode="tel"
        autoComplete="off"
        defaultValue={formatPhone(defaults?.altPhone)}
        error={errors.altPhone}
      />
      <Field
        label="Stage / SACCO"
        name="stage"
        autoComplete="off"
        placeholder="e.g. Kireka stage"
        defaultValue={defaults?.stage ?? ""}
        error={errors.stage}
      />
      <Field
        label="Next of kin name"
        name="nextOfKinName"
        autoComplete="off"
        defaultValue={defaults?.nextOfKinName ?? ""}
        error={errors.nextOfKinName}
      />
      <Field
        label="Next of kin phone"
        name="nextOfKinPhone"
        type="tel"
        inputMode="tel"
        autoComplete="off"
        defaultValue={formatPhone(defaults?.nextOfKinPhone)}
        error={errors.nextOfKinPhone}
      />
      {showNin ? (
        <Field
          label="National ID number (NIN)"
          name="nin"
          autoComplete="off"
          autoCapitalize="characters"
          placeholder="CM…"
          defaultValue={ninDefault ?? ""}
          hint="Only admins and managers can see this after saving."
          error={errors.nin}
        />
      ) : (
        <input type="hidden" name="nin" value="" />
      )}
      <Field
        label="Notes"
        name="notes"
        autoComplete="off"
        defaultValue={defaults?.notes ?? ""}
        error={errors.notes}
      />
    </div>
  );
}

/** Bike inputs. Field names match `bikeSchema`. */
export function BikeFields({
  errors,
  defaults,
  plateLocked,
  onPlateBlur,
}: {
  errors: Errors;
  defaults?: Motorcycle | null;
  /** The plate is the bike's ID and can't change once registered. */
  plateLocked?: boolean;
  onPlateBlur?: (plate: string) => void;
}) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {plateLocked ? (
        <input type="hidden" name="plate" value={defaults?.plate ?? ""} />
      ) : (
        <Field
          label="Number plate"
          name="plate"
          required
          autoComplete="off"
          autoCapitalize="characters"
          placeholder="UEK 123A"
          className="font-mono uppercase"
          defaultValue={defaults?.plate}
          onBlur={(e) => onPlateBlur?.(e.target.value)}
          error={errors.plate}
        />
      )}
      <Select
        label="Vehicle type"
        name="category"
        defaultValue={defaults?.category ?? "motorcycle"}
        error={errors.category}
      >
        {VEHICLE_CATEGORIES.map((c) => (
          <option key={c} value={c}>
            {VEHICLE_LABELS[c]}
          </option>
        ))}
      </Select>
      <Field
        label="Make"
        name="make"
        list="bike-makes"
        autoComplete="off"
        placeholder="e.g. Bajaj"
        defaultValue={defaults?.make ?? ""}
        error={errors.make}
      />
      <datalist id="bike-makes">
        {COMMON_MAKES.map((m) => (
          <option key={m} value={m} />
        ))}
      </datalist>
      <Field
        label="Model"
        name="model"
        autoComplete="off"
        placeholder="e.g. Boxer"
        defaultValue={defaults?.model ?? ""}
        error={errors.model}
      />
      <Field
        label="Colour"
        name="colour"
        autoComplete="off"
        defaultValue={defaults?.colour ?? ""}
        error={errors.colour}
      />
      <Field
        label="Chassis number"
        name="chassisNo"
        autoComplete="off"
        autoCapitalize="characters"
        defaultValue={defaults?.chassisNo ?? ""}
        error={errors.chassisNo}
      />
      <Field
        label="Engine number"
        name="engineNo"
        autoComplete="off"
        autoCapitalize="characters"
        defaultValue={defaults?.engineNo ?? ""}
        error={errors.engineNo}
      />
      <Field
        label="Bike owner (if not the rider)"
        name="ownerName"
        autoComplete="off"
        defaultValue={defaults?.ownerName ?? ""}
        error={errors.ownerName}
      />
      <Field
        label="Owner's phone"
        name="ownerPhone"
        type="tel"
        inputMode="tel"
        autoComplete="off"
        defaultValue={formatPhone(defaults?.ownerPhone)}
        error={errors.ownerPhone}
      />
    </div>
  );
}

/** Pull the named fields out of a FormData as plain strings. */
export function pick(form: FormData, names: readonly string[]): Record<string, string> {
  return Object.fromEntries(names.map((n) => [n, String(form.get(n) ?? "")]));
}

export const RIDER_FIELDS = [
  "name",
  "phone",
  "altPhone",
  "nextOfKinName",
  "nextOfKinPhone",
  "stage",
  "notes",
  "nin",
] as const;

export const BIKE_FIELDS = [
  "plate",
  "category",
  "make",
  "model",
  "colour",
  "chassisNo",
  "engineNo",
  "ownerName",
  "ownerPhone",
] as const;
