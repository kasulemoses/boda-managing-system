import type { DocumentData, DocumentSnapshot } from "firebase/firestore";
import { isRole } from "@/lib/auth/roles";
import {
  VEHICLE_CATEGORIES,
  type Branch,
  type Customer,
  type Member,
  type Motorcycle,
  type ParkingSession,
  type Approval,
  type Expense,
  type ExpenseCategory,
  EXPENSE_CATEGORIES,
  type Payment,
  type PaymentMethod,
  type SessionStatus,
  type Shift,
  type Organization,
  type Rate,
  type VehicleCategory,
} from "@/types/models";

type TimestampLike = { toDate: () => Date } | null | undefined;

export function toDate(value: unknown): Date | null {
  const ts = value as TimestampLike;
  return ts && typeof ts.toDate === "function" ? ts.toDate() : null;
}

export function memberFromData(data: DocumentData): Member | null {
  if (!isRole(data.role) || typeof data.uid !== "string" || typeof data.orgId !== "string") {
    return null;
  }
  return {
    uid: data.uid,
    orgId: data.orgId,
    role: data.role,
    status: data.status === "active" ? "active" : "disabled",
    displayName: data.displayName ?? "",
    email: data.email ?? null,
    phone: data.phone ?? null,
    loginType: data.loginType === "phone" ? "phone" : "email",
    branchIds: Array.isArray(data.branchIds) ? data.branchIds : [],
    createdBy: data.createdBy ?? "",
    createdAt: toDate(data.createdAt),
    updatedAt: toDate(data.updatedAt),
  };
}

export function organizationFromSnap(snap: DocumentSnapshot): Organization | null {
  const data = snap.data();
  if (!data) return null;
  return {
    id: snap.id,
    name: data.name ?? "",
    phone: data.phone ?? null,
    plan: "free",
    settings: {
      currency: data.settings?.currency ?? "UGX",
      timezone: data.settings?.timezone ?? "Africa/Kampala",
      allowCreditRelease: data.settings?.allowCreditRelease ?? true,
      receiptFooter: data.settings?.receiptFooter ?? "",
    },
    createdBy: data.createdBy ?? "",
    createdAt: toDate(data.createdAt),
    updatedAt: toDate(data.updatedAt),
  };
}

export function branchFromSnap(snap: DocumentSnapshot): Branch | null {
  const data = snap.data();
  if (!data) return null;
  return {
    id: snap.id,
    name: data.name ?? "",
    location: data.location ?? null,
    capacity: data.capacity ?? null,
    ticketPrefix: data.ticketPrefix ?? "A",
    active: data.active !== false,
    createdAt: toDate(data.createdAt),
  };
}

export function rateFromSnap(snap: DocumentSnapshot): Rate | null {
  const data = snap.data();
  if (!data || !(VEHICLE_CATEGORIES as readonly string[]).includes(snap.id)) return null;
  return {
    category: snap.id as VehicleCategory,
    active: data.active === true,
    nightAmount: Number(data.nightAmount ?? 0),
    dayAmount: Number(data.dayAmount ?? 0),
    nightStart: data.nightStart ?? "19:00",
    nightEnd: data.nightEnd ?? "07:00",
    graceMinutes: Number(data.graceMinutes ?? 0),
    payTiming: data.payTiming === "checkin" ? "checkin" : "checkout",
    updatedAt: toDate(data.updatedAt),
    updatedBy: data.updatedBy ?? "",
  };
}

export function customerFromSnap(snap: DocumentSnapshot): Customer | null {
  const data = snap.data();
  if (!data) return null;
  return {
    id: snap.id,
    name: data.name ?? "",
    phone: data.phone ?? "",
    altPhone: data.altPhone ?? null,
    nextOfKinName: data.nextOfKinName ?? null,
    nextOfKinPhone: data.nextOfKinPhone ?? null,
    stage: data.stage ?? null,
    notes: data.notes ?? null,
    balance: Number(data.balance ?? 0),
    photoPath: data.photoPath ?? null,
    createdAt: toDate(data.createdAt),
    createdBy: data.createdBy ?? "",
    updatedAt: toDate(data.updatedAt),
  };
}

export function motorcycleFromSnap(snap: DocumentSnapshot): Motorcycle | null {
  const data = snap.data();
  if (!data) return null;
  const category = (VEHICLE_CATEGORIES as readonly string[]).includes(data.category)
    ? (data.category as VehicleCategory)
    : "motorcycle";
  return {
    plateKey: snap.id,
    plate: data.plate ?? snap.id,
    category,
    make: data.make ?? null,
    model: data.model ?? null,
    colour: data.colour ?? null,
    chassisNo: data.chassisNo ?? null,
    engineNo: data.engineNo ?? null,
    ownerName: data.ownerName ?? null,
    ownerPhone: data.ownerPhone ?? null,
    riderIds: Array.isArray(data.riderIds) ? data.riderIds : [],
    parkedSessionId: data.parkedSessionId ?? null,
    photoPath: data.photoPath ?? null,
    watchlist: {
      flagged: data.watchlist?.flagged === true,
      reason: data.watchlist?.reason ?? null,
      by: data.watchlist?.by ?? null,
      at: toDate(data.watchlist?.at),
    },
    createdAt: toDate(data.createdAt),
    createdBy: data.createdBy ?? "",
    updatedAt: toDate(data.updatedAt),
  };
}

export function sessionFromSnap(snap: DocumentSnapshot): ParkingSession | null {
  // "estimate" shows the local time for writes still waiting to sync (offline).
  const d = snap.data({ serverTimestamps: "estimate" });
  if (!d) return null;
  return {
    id: snap.id,
    ticketNo: d.ticketNo ?? "",
    offlineTicket: d.offlineTicket === true,
    branchId: d.branchId ?? "",
    plateKey: d.plateKey ?? "",
    plate: d.plate ?? d.plateKey ?? "",
    category: d.category ?? "motorcycle",
    customerId: d.customerId ?? "",
    customerName: d.customerName ?? "",
    customerPhone: d.customerPhone ?? "",
    rate: {
      category: d.rate?.category ?? d.category ?? "motorcycle",
      nightAmount: Number(d.rate?.nightAmount ?? 0),
      dayAmount: Number(d.rate?.dayAmount ?? 0),
      nightStart: d.rate?.nightStart ?? "19:00",
      nightEnd: d.rate?.nightEnd ?? "07:00",
      graceMinutes: Number(d.rate?.graceMinutes ?? 0),
    },
    timeZone: d.timeZone ?? "Africa/Kampala",
    belongings: Array.isArray(d.belongings) ? d.belongings : [],
    belongingsNote: d.belongingsNote ?? null,
    photos: Array.isArray(d.photos) ? d.photos : [],
    flaggedAtCheckIn: d.flaggedAtCheckIn === true,
    status: (["parked", "pending_approval", "released", "void"].includes(d.status)
      ? d.status
      : "parked") as SessionStatus,
    checkInAt: toDate(d.checkInAt),
    checkInBy: d.checkInBy ?? "",
    checkInByName: d.checkInByName ?? "",
    checkOutAt: toDate(d.checkOutAt),
    checkOutBy: d.checkOutBy ?? null,
    checkOutByName: d.checkOutByName ?? null,
    fee: d.fee ?? null,
    amountPaid: Number(d.amountPaid ?? 0),
    creditAmount: d.creditAmount ?? null,
    pendingApprovalId: d.pendingApprovalId ?? null,
    belongingsReturned: d.belongingsReturned ?? null,
  };
}

export function paymentFromSnap(snap: DocumentSnapshot): Payment | null {
  const d = snap.data({ serverTimestamps: "estimate" });
  if (!d) return null;
  return {
    id: snap.id,
    sessionId: d.sessionId ?? null,
    branchId: d.branchId ?? "",
    plateKey: d.plateKey ?? "",
    customerId: d.customerId ?? "",
    amount: Number(d.amount ?? 0),
    method: (["cash", "mtn", "airtel"].includes(d.method) ? d.method : "cash") as PaymentMethod,
    reference: d.reference ?? null,
    stage: d.stage === "checkin" || d.stage === "debt" ? d.stage : "checkout",
    shiftId: d.shiftId ?? "",
    receivedBy: d.receivedBy ?? "",
    receivedByName: d.receivedByName ?? "",
    at: toDate(d.at),
  };
}

export function shiftFromSnap(snap: DocumentSnapshot): Shift | null {
  const d = snap.data({ serverTimestamps: "estimate" });
  if (!d) return null;
  return {
    id: snap.id,
    staffId: d.staffId ?? "",
    staffName: d.staffName ?? "",
    branchId: d.branchId ?? "",
    status: d.status === "closed" ? "closed" : "open",
    openedAt: toDate(d.openedAt),
    openingFloat: Number(d.openingFloat ?? 0),
    closedAt: toDate(d.closedAt),
    expectedCash: d.expectedCash ?? null,
    expectedMobile: d.expectedMobile ?? null,
    tillExpenses: d.tillExpenses ?? null,
    countedCash: d.countedCash ?? null,
    cashVariance: d.cashVariance ?? null,
    closeNote: d.closeNote ?? null,
  };
}

export function approvalFromSnap(snap: DocumentSnapshot): Approval | null {
  const d = snap.data({ serverTimestamps: "estimate" });
  if (!d) return null;
  return {
    id: snap.id,
    kind: d.kind === "void" ? "void" : "credit",
    status: d.status === "approved" || d.status === "rejected" ? d.status : "pending",
    sessionId: d.sessionId ?? "",
    ticketNo: d.ticketNo ?? "",
    plateKey: d.plateKey ?? "",
    plate: d.plate ?? "",
    customerId: d.customerId ?? "",
    customerName: d.customerName ?? "",
    amount: Number(d.amount ?? 0),
    reason: d.reason ?? "",
    requestedBy: d.requestedBy ?? "",
    requestedByName: d.requestedByName ?? "",
    requestedAt: toDate(d.requestedAt),
    decidedBy: d.decidedBy ?? null,
    decidedByName: d.decidedByName ?? null,
    decidedAt: toDate(d.decidedAt),
  };
}

export function expenseFromSnap(snap: DocumentSnapshot): Expense | null {
  const d = snap.data({ serverTimestamps: "estimate" });
  if (!d) return null;
  return {
    id: snap.id,
    category: ((EXPENSE_CATEGORIES as readonly string[]).includes(d.category)
      ? d.category
      : "other") as ExpenseCategory,
    amount: Number(d.amount ?? 0),
    note: d.note ?? null,
    paidFrom: d.paidFrom === "owner" ? "owner" : "till",
    shiftId: d.shiftId ?? null,
    branchId: d.branchId ?? "",
    recordedBy: d.recordedBy ?? "",
    recordedByName: d.recordedByName ?? "",
    at: toDate(d.at),
  };
}
