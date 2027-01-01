import { AxiosError } from 'axios';
import type { AxiosAdapter, AxiosResponse, InternalAxiosRequestConfig } from 'axios';
import type { CreateAppointmentPayload, MockPaymentPayload } from '@/types';

/**
 * Built-in demo backend.
 *
 * The patient portal used to talk to a REST API that no longer exists. Everything the
 * UI needs (doctors, availability, booking, appointments, prescriptions, profile) is
 * now served from this module instead: a small in-browser implementation of the same
 * endpoints, with the data kept in localStorage so the demo behaves like a real app
 * across reloads. Nothing here leaves the browser.
 *
 * Set `VITE_API_BASE_URL` to point the client at a real API again; when it is empty
 * (the default) this adapter handles every request.
 */

// ---------------------------------------------------------------------------
// Stored shapes
// ---------------------------------------------------------------------------

type AppointmentMode = 'Online' | 'InClinic';
type PaymentMethod = 'Cash' | 'Online';
type PaymentStatus = 'Paid' | 'Refunded' | 'Pending';
type AppointmentStatus = 'confirmed' | 'arrived' | 'completed' | 'cancelled' | 'NoShow';

interface StoredUser {
  id: number;
  name: string;
  email: string;
  phone: string;
  password: string;
  avatarUrl?: string;
  role: 'patient';
  isActive: boolean;
}

interface StoredPayment {
  id: number;
  amount: number;
  method: PaymentMethod;
  status: PaymentStatus;
  transactionRef: string;
  paidAt: string;
}

interface StoredPrescriptionLine {
  drug: string;
  dosage: string;
  duration: string;
}

interface StoredVisit {
  id: number;
  appointmentId: number;
  patientId: number;
  diagnosis: string;
  notes: string;
  createdAt: string;
  editableUntil: string;
  isEditable: boolean;
  prescription: StoredPrescriptionLine[];
}

interface StoredAppointment {
  id: number;
  patientId: number;
  patientName: string;
  doctorId: string;
  doctorName: string;
  serviceId: number;
  serviceName: string;
  date: string;
  startTime: string;
  endTime: string;
  mode: AppointmentMode;
  status: AppointmentStatus;
  paymentMethod: PaymentMethod;
  meetingLink: string;
  price: number;
  createdByRole: string;
  createdAt: string;
  payment: StoredPayment;
}

interface MockDb {
  version: number;
  users: StoredUser[];
  appointments: StoredAppointment[];
  visits: StoredVisit[];
  counters: { user: number; appointment: number; payment: number; visit: number };
}

// ---------------------------------------------------------------------------
// Doctor catalogue (read-only demo data)
// ---------------------------------------------------------------------------

interface CatalogueService {
  id: number;
  name: string;
  durationMinutes: number;
  price: number;
}

interface CatalogueDoctor {
  id: string;
  displayName: string;
  specialization: string;
  bio: string;
  rating: number;
  reviewCount: number;
  yearsExperience: number;
  services: CatalogueService[];
}

const DOCTORS: CatalogueDoctor[] = [
  {
    id: 'doc-nourhan-elsayed',
    displayName: 'Dr. Nourhan El-Sayed',
    specialization: 'Cardiology',
    bio: 'Consultant cardiologist with twelve years in interventional cardiology. Follows hypertension, arrhythmia and post-stent patients, and runs the clinic echocardiography lab.',
    rating: 4.8,
    reviewCount: 214,
    yearsExperience: 12,
    services: [
      { id: 101, name: 'Cardiology consultation', durationMinutes: 30, price: 350 },
      { id: 102, name: 'Follow-up visit', durationMinutes: 20, price: 250 },
      { id: 103, name: 'ECG and report', durationMinutes: 15, price: 300 }
    ]
  },
  {
    id: 'doc-ahmed-kamel',
    displayName: 'Dr. Ahmed Kamel',
    specialization: 'Dermatology',
    bio: 'Dermatologist treating acne, eczema and hair loss, with a focus on long-term skin care plans rather than one-off prescriptions.',
    rating: 4.6,
    reviewCount: 128,
    yearsExperience: 8,
    services: [
      { id: 201, name: 'Dermatology consultation', durationMinutes: 25, price: 300 },
      { id: 202, name: 'Skin check-up', durationMinutes: 20, price: 220 }
    ]
  },
  {
    id: 'doc-salma-ibrahim',
    displayName: 'Dr. Salma Ibrahim',
    specialization: 'Pediatrics',
    bio: 'Pediatrician covering newborn follow-up, growth monitoring and childhood vaccinations. Ten years between the university hospital and private practice.',
    rating: 4.9,
    reviewCount: 340,
    yearsExperience: 10,
    services: [
      { id: 301, name: 'Child consultation', durationMinutes: 30, price: 280 },
      { id: 302, name: 'Newborn follow-up', durationMinutes: 25, price: 250 },
      { id: 303, name: 'Vaccination visit', durationMinutes: 15, price: 180 }
    ]
  },
  {
    id: 'doc-youssef-adel',
    displayName: 'Dr. Youssef Adel',
    specialization: 'Orthopedics',
    bio: 'Orthopedic surgeon working on sports injuries, knee and shoulder pain, and post-fracture rehabilitation.',
    rating: 4.5,
    reviewCount: 96,
    yearsExperience: 14,
    services: [
      { id: 401, name: 'Orthopedic consultation', durationMinutes: 30, price: 400 },
      { id: 402, name: 'Joint injection', durationMinutes: 20, price: 550 }
    ]
  },
  {
    id: 'doc-mona-hassan',
    displayName: 'Dr. Mona Hassan',
    specialization: 'Internal Medicine',
    bio: 'Internist handling diabetes, thyroid disorders and general medical reviews, with a dietitian on site for shared care plans.',
    rating: 4.7,
    reviewCount: 180,
    yearsExperience: 9,
    services: [
      { id: 501, name: 'Internal medicine consultation', durationMinutes: 30, price: 320 },
      { id: 502, name: 'Diabetes review', durationMinutes: 25, price: 280 }
    ]
  },
  {
    id: 'doc-karim-mostafa',
    displayName: 'Dr. Karim Mostafa',
    specialization: 'ENT',
    bio: 'Ear, nose and throat specialist for sinusitis, hearing checks and tonsil problems in adults and children.',
    rating: 4.4,
    reviewCount: 74,
    yearsExperience: 6,
    services: [
      { id: 601, name: 'ENT consultation', durationMinutes: 25, price: 260 },
      { id: 602, name: 'Hearing test', durationMinutes: 20, price: 300 }
    ]
  }
];

const DEMO_EMAIL = 'demo@clarity.clinic';
const DEMO_PASSWORD = 'demo1234';

// ---------------------------------------------------------------------------
// Date helpers
// ---------------------------------------------------------------------------

const pad = (value: number) => String(value).padStart(2, '0');

/** Local calendar date as YYYY-MM-DD (never shifts across time zones). */
function toISODate(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function todayISO(): string {
  return toISODate(new Date());
}

function addDays(days: number): Date {
  const date = new Date();
  date.setHours(12, 0, 0, 0);
  date.setDate(date.getDate() + days);
  return date;
}

/** The clinic works Sunday to Thursday; Friday and Saturday are closed. */
function isWorkingDay(date: Date): boolean {
  const day = date.getDay();
  return day !== 5 && day !== 6;
}

function minutesToLabel(minutes: number): string {
  return `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`;
}

function hashString(value: string): number {
  let hash = 0;
  for (let i = 0; i < value.length; i += 1) {
    hash = (hash * 31 + value.charCodeAt(i)) % 1000003;
  }
  return hash;
}

// ---------------------------------------------------------------------------
// Seed + persistence
// ---------------------------------------------------------------------------

const STORAGE_KEY = 'clarity-clinic-db-v1';
const DB_VERSION = 1;

function buildSeed(): MockDb {
  const now = new Date().toISOString();

  const users: StoredUser[] = [
    {
      id: 1,
      name: 'Sara Mahmoud',
      email: DEMO_EMAIL,
      phone: '+20 100 123 4567',
      password: DEMO_PASSWORD,
      role: 'patient',
      isActive: true
    }
  ];

  const appointments: StoredAppointment[] = [
    {
      id: 1,
      patientId: 1,
      patientName: 'Sara Mahmoud',
      doctorId: 'doc-nourhan-elsayed',
      doctorName: 'Dr. Nourhan El-Sayed',
      serviceId: 101,
      serviceName: 'Cardiology consultation',
      date: toISODate(addDays(1)),
      startTime: '10:00',
      endTime: '10:30',
      mode: 'Online',
      status: 'confirmed',
      paymentMethod: 'Online',
      meetingLink: 'https://meet.jit.si/ClarityClinic-1',
      price: 350,
      createdByRole: 'patient',
      createdAt: now,
      payment: {
        id: 1,
        amount: 350,
        method: 'Online',
        status: 'Paid',
        transactionRef: 'PAY-1-4821',
        paidAt: now
      }
    },
    {
      id: 2,
      patientId: 1,
      patientName: 'Sara Mahmoud',
      doctorId: 'doc-salma-ibrahim',
      doctorName: 'Dr. Salma Ibrahim',
      serviceId: 302,
      serviceName: 'Newborn follow-up',
      date: toISODate(addDays(4)),
      startTime: '12:30',
      endTime: '12:55',
      mode: 'InClinic',
      status: 'confirmed',
      paymentMethod: 'Cash',
      meetingLink: '',
      price: 250,
      createdByRole: 'patient',
      createdAt: now,
      payment: {
        id: 2,
        amount: 250,
        method: 'Cash',
        status: 'Pending',
        transactionRef: '',
        paidAt: ''
      }
    },
    {
      id: 3,
      patientId: 1,
      patientName: 'Sara Mahmoud',
      doctorId: 'doc-mona-hassan',
      doctorName: 'Dr. Mona Hassan',
      serviceId: 501,
      serviceName: 'Internal medicine consultation',
      date: toISODate(addDays(-18)),
      startTime: '11:00',
      endTime: '11:30',
      mode: 'InClinic',
      status: 'completed',
      paymentMethod: 'Cash',
      meetingLink: '',
      price: 320,
      createdByRole: 'patient',
      createdAt: now,
      payment: {
        id: 3,
        amount: 320,
        method: 'Cash',
        status: 'Paid',
        transactionRef: 'CASH-3-1180',
        paidAt: toISODate(addDays(-18))
      }
    },
    {
      id: 4,
      patientId: 1,
      patientName: 'Sara Mahmoud',
      doctorId: 'doc-ahmed-kamel',
      doctorName: 'Dr. Ahmed Kamel',
      serviceId: 201,
      serviceName: 'Dermatology consultation',
      date: toISODate(addDays(-46)),
      startTime: '09:30',
      endTime: '09:55',
      mode: 'InClinic',
      status: 'cancelled',
      paymentMethod: 'Online',
      meetingLink: '',
      price: 300,
      createdByRole: 'patient',
      createdAt: now,
      payment: {
        id: 4,
        amount: 300,
        method: 'Online',
        status: 'Refunded',
        transactionRef: 'PAY-4-9032',
        paidAt: toISODate(addDays(-47))
      }
    }
  ];

  const visits: StoredVisit[] = [
    {
      id: 1,
      appointmentId: 3,
      patientId: 1,
      diagnosis: 'Type 2 diabetes, controlled',
      notes: 'HbA1c 6.8%, down from 7.4%. Continue the current dose and repeat the test in three months.',
      createdAt: toISODate(addDays(-18)),
      editableUntil: toISODate(addDays(-11)),
      isEditable: false,
      prescription: [
        { drug: 'Metformin 850 mg', dosage: 'One tablet twice daily after meals', duration: '90 days' },
        { drug: 'Vitamin D3 20000 IU', dosage: 'One capsule weekly', duration: '8 weeks' }
      ]
    },
    {
      id: 2,
      appointmentId: 4,
      patientId: 1,
      diagnosis: 'Seasonal allergic dermatitis',
      notes: 'Patchy rash on both forearms. Avoid scented soaps; review if it spreads.',
      createdAt: toISODate(addDays(-52)),
      editableUntil: toISODate(addDays(-45)),
      isEditable: false,
      prescription: [
        { drug: 'Cetirizine 10 mg', dosage: 'One tablet at night', duration: '14 days' },
        { drug: 'Hydrocortisone 1% cream', dosage: 'Thin layer twice daily', duration: '10 days' }
      ]
    }
  ];

  return {
    version: DB_VERSION,
    users,
    appointments,
    visits,
    counters: { user: 1, appointment: 4, payment: 4, visit: 2 }
  };
}

let cache: MockDb | null = null;

function loadDb(): MockDb {
  if (cache) return cache;

  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as MockDb;
      if (parsed && parsed.version === DB_VERSION && Array.isArray(parsed.users)) {
        cache = parsed;
        return cache;
      }
    }
  } catch {
    // Corrupt or unavailable storage: fall through to a fresh seed.
  }

  cache = buildSeed();
  saveDb();
  return cache;
}

function saveDb(): void {
  if (!cache) return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(cache));
  } catch {
    // Storage full or blocked (private mode): the demo still works for this session.
  }
}

/** Wipe the demo data and start over from the seed. Handy from the console. */
export function resetMockBackend(): void {
  cache = null;
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore
  }
}

// ---------------------------------------------------------------------------
// Domain helpers
// ---------------------------------------------------------------------------

function publicUser(user: StoredUser) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    phone: user.phone,
    avatarUrl: user.avatarUrl,
    role: user.role,
    isActive: user.isActive
  };
}

function findDoctor(id: string): CatalogueDoctor | undefined {
  return DOCTORS.find((doctor) => doctor.id === id);
}

function servicesOf(doctor: CatalogueDoctor) {
  return doctor.services.map((service) => ({
    ...service,
    doctorId: doctor.id,
    doctorName: doctor.displayName
  }));
}

function summarise(doctor: CatalogueDoctor) {
  return {
    id: doctor.id,
    displayName: doctor.displayName,
    specialization: doctor.specialization,
    photoUrl: null,
    bio: doctor.bio,
    services: servicesOf(doctor),
    rating: doctor.rating,
    reviewCount: doctor.reviewCount,
    yearsExperience: doctor.yearsExperience
  };
}

/** Next open days for a doctor, skipping closed days and fully booked ones. */
function nearestAvailableDates(doctorId: string, serviceId?: number): string[] {
  const db = loadDb();
  const dates: string[] = [];

  for (let offset = 0; offset < 21 && dates.length < 6; offset += 1) {
    const day = addDays(offset);
    if (!isWorkingDay(day)) continue;
    const iso = toISODate(day);
    const slots = buildSlots(doctorId, iso, serviceId, db);
    if (slots.length > 0) dates.push(iso);
  }

  return dates;
}

function buildSlots(
  doctorId: string,
  date: string,
  serviceId: number | undefined,
  db: MockDb
): string[] {
  const doctor = findDoctor(doctorId);
  if (!doctor) return [];

  const service =
    doctor.services.find((item) => item.id === serviceId) ?? doctor.services[0] ?? null;
  const duration = service?.durationMinutes ?? 30;

  const day = new Date(`${date}T12:00:00`);
  if (Number.isNaN(day.getTime()) || !isWorkingDay(day)) return [];

  const taken = new Set(
    db.appointments
      .filter(
        (appointment) =>
          appointment.doctorId === doctorId &&
          appointment.date === date &&
          appointment.status !== 'cancelled' &&
          appointment.status !== 'NoShow'
      )
      .map((appointment) => appointment.startTime)
  );

  const now = new Date();
  const isToday = date === todayISO();
  const nowMinutes = now.getHours() * 60 + now.getMinutes();

  const slots: string[] = [];
  for (let minutes = 9 * 60; minutes + duration <= 17 * 60; minutes += 30) {
    const label = minutesToLabel(minutes);
    if (taken.has(label)) continue;
    if (isToday && minutes <= nowMinutes + 30) continue;
    // A stable sprinkling of busy slots so the schedule looks like a real one.
    if (hashString(`${doctorId}|${date}|${label}`) % 5 === 0) continue;
    slots.push(label);
  }

  return slots;
}

function addMinutes(time: string, minutes: number): string {
  const [hours, mins] = time.split(':').map(Number);
  return minutesToLabel(hours * 60 + mins + minutes);
}

function visitFor(appointmentId: number, db: MockDb) {
  const visit = db.visits.find((item) => item.appointmentId === appointmentId);
  if (!visit) return null;
  return {
    id: visit.id,
    appointmentId: visit.appointmentId,
    diagnosis: visit.diagnosis,
    notes: visit.notes,
    createdAt: visit.createdAt,
    editableUntil: visit.editableUntil,
    isEditable: visit.isEditable,
    prescription: visit.prescription
  };
}

function appointmentView(appointment: StoredAppointment, db: MockDb) {
  return { ...appointment, visit: visitFor(appointment.id, db) };
}

// ---------------------------------------------------------------------------
// Request plumbing
// ---------------------------------------------------------------------------

interface MockRequest {
  method: string;
  path: string;
  query: Record<string, string>;
  body: Record<string, unknown>;
  token: string | null;
}

type MockHandler = (request: MockRequest) => unknown;

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function httpError(status: number, message: string): AxiosError {
  return new AxiosError(
    message,
    status === 401 ? 'ERR_UNAUTHORIZED' : 'ERR_BAD_REQUEST',
    undefined,
    undefined,
    {
      status,
      statusText: message,
      data: { message },
      headers: {},
      config: {} as InternalAxiosRequestConfig
    } as AxiosResponse
  );
}

function currentUser(request: MockRequest): StoredUser {
  const db = loadDb();
  const token = request.token ?? '';
  const match = /^mock-token-(\d+)$/.exec(token);
  const user = match ? db.users.find((item) => item.id === Number(match[1])) : undefined;
  if (!user) throw httpError(401, 'Your session has expired. Please sign in again.');
  return user;
}

function makeToken(user: StoredUser): string {
  return `mock-token-${user.id}`;
}

function nextId(key: keyof MockDb['counters']): number {
  const db = loadDb();
  db.counters[key] += 1;
  return db.counters[key];
}

// ---------------------------------------------------------------------------
// Endpoints
// ---------------------------------------------------------------------------

const handlers: Array<{ method: string; pattern: RegExp; handle: MockHandler }> = [
  // --- auth ---------------------------------------------------------------
  {
    method: 'POST',
    pattern: /^\/auth\/login$/,
    handle: ({ body }) => {
      const db = loadDb();
      const email = String(body.email ?? '').trim().toLowerCase();
      const password = String(body.password ?? '');
      const user = db.users.find((item) => item.email.toLowerCase() === email);
      if (!user || user.password !== password) {
        throw httpError(401, 'This email or password did not match.');
      }
      return { user: publicUser(user), token: makeToken(user) };
    }
  },
  {
    method: 'POST',
    pattern: /^\/auth\/register$/,
    handle: ({ body }) => {
      const db = loadDb();
      const email = String(body.email ?? '').trim().toLowerCase();
      if (!email) throw httpError(400, 'An email address is required.');
      if (db.users.some((item) => item.email.toLowerCase() === email)) {
        throw httpError(409, 'An account with this email already exists.');
      }
      const user: StoredUser = {
        id: nextId('user'),
        name: String(body.displayName ?? 'Patient'),
        email,
        phone: String(body.phone ?? ''),
        password: String(body.password ?? ''),
        role: 'patient',
        isActive: true
      };
      db.users.push(user);
      saveDb();
      return { user: publicUser(user), token: makeToken(user) };
    }
  },
  {
    method: 'GET',
    pattern: /^\/auth\/me$/,
    handle: (request) => publicUser(currentUser(request))
  },
  {
    method: 'PUT',
    pattern: /^\/auth\/profile$/,
    handle: (request) => {
      const user = currentUser(request);
      const db = loadDb();
      if (typeof request.body.displayName === 'string' && request.body.displayName.trim()) {
        user.name = request.body.displayName.trim();
      }
      if (typeof request.body.phone === 'string' && request.body.phone.trim()) {
        user.phone = request.body.phone.trim();
      }
      if (typeof request.body.avatarUrl === 'string') {
        user.avatarUrl = request.body.avatarUrl.trim() || undefined;
      }
      saveDb();
      db.appointments
        .filter((appointment) => appointment.patientId === user.id)
        .forEach((appointment) => {
          appointment.patientName = user.name;
        });
      saveDb();
      return publicUser(user);
    }
  },
  {
    method: 'PUT',
    pattern: /^\/auth\/password$/,
    handle: (request) => {
      const user = currentUser(request);
      const current = String(request.body.current ?? '');
      const next = String(request.body.new ?? '');
      if (user.password !== current) {
        throw httpError(400, 'The current password is incorrect.');
      }
      if (next.length < 8) {
        throw httpError(400, 'The new password must be at least 8 characters.');
      }
      user.password = next;
      saveDb();
      return { success: true };
    }
  },

  // --- doctors ------------------------------------------------------------
  {
    method: 'GET',
    pattern: /^\/doctors$/,
    handle: ({ query }) => {
      const search = (query.search ?? '').trim().toLowerCase();
      const specialization = (query.specialization ?? '').trim().toLowerCase();

      const items = DOCTORS.filter((doctor) => {
        const matchesSpecialization =
          !specialization || doctor.specialization.toLowerCase() === specialization;
        const matchesSearch =
          !search ||
          doctor.displayName.toLowerCase().includes(search) ||
          doctor.specialization.toLowerCase().includes(search) ||
          doctor.bio.toLowerCase().includes(search);
        return matchesSpecialization && matchesSearch;
      }).map(summarise);

      return { items };
    }
  },
  {
    method: 'GET',
    pattern: /^\/doctors\/([^/]+)\/slots$/,
    handle: ({ path, query }) => {
      const doctorId = decodeURIComponent(/^\/doctors\/([^/]+)\/slots$/.exec(path)![1]);
      const date = query.date ?? '';
      const serviceId = query.serviceId ? Number(query.serviceId) : undefined;
      const db = loadDb();
      return { date, slots: buildSlots(doctorId, date, serviceId, db) };
    }
  },
  {
    method: 'GET',
    pattern: /^\/doctors\/([^/]+)$/,
    handle: ({ path }) => {
      const doctorId = decodeURIComponent(/^\/doctors\/([^/]+)$/.exec(path)![1]);
      const doctor = findDoctor(doctorId);
      if (!doctor) throw httpError(404, 'This doctor could not be found.');
      return {
        ...summarise(doctor),
        nearestAvailableDates: nearestAvailableDates(doctorId)
      };
    }
  },

  // --- booking ------------------------------------------------------------
  {
    method: 'POST',
    pattern: /^\/appointments$/,
    handle: (request) => {
      const user = currentUser(request);
      const db = loadDb();
      const payload = request.body as unknown as CreateAppointmentPayload;

      const doctor = findDoctor(payload.doctorId);
      if (!doctor) throw httpError(404, 'This doctor could not be found.');

      const service = doctor.services.find((item) => item.id === payload.serviceId);
      if (!service) throw httpError(400, 'Please choose one of the doctor services.');

      if (!payload.date || !payload.startTime) {
        throw httpError(400, 'Please choose a date and a time slot.');
      }

      const openSlots = buildSlots(payload.doctorId, payload.date, payload.serviceId, db);
      if (!openSlots.includes(payload.startTime)) {
        throw httpError(409, 'That time slot was just taken. Please pick another one.');
      }

      const appointmentId = nextId('appointment');
      const paymentId = nextId('payment');
      const mode: AppointmentMode = payload.mode === 'Online' ? 'Online' : 'InClinic';
      const paymentMethod: PaymentMethod = payload.paymentMethod === 'Online' ? 'Online' : 'Cash';

      const appointment: StoredAppointment = {
        id: appointmentId,
        patientId: user.id,
        patientName: user.name,
        doctorId: doctor.id,
        doctorName: doctor.displayName,
        serviceId: service.id,
        serviceName: service.name,
        date: payload.date,
        startTime: payload.startTime,
        endTime: addMinutes(payload.startTime, service.durationMinutes),
        mode,
        status: 'confirmed',
        paymentMethod,
        meetingLink: mode === 'Online' ? `https://meet.jit.si/ClarityClinic-${appointmentId}` : '',
        price: service.price,
        createdByRole: 'patient',
        createdAt: new Date().toISOString(),
        payment: {
          id: paymentId,
          amount: service.price,
          method: paymentMethod,
          status: paymentMethod === 'Cash' ? 'Pending' : 'Pending',
          transactionRef: '',
          paidAt: ''
        }
      };

      db.appointments.push(appointment);
      saveDb();

      return {
        appointment: appointmentView(appointment, db),
        payment: {
          id: paymentId,
          checkoutUrl: `https://checkout.clarity.clinic/mock/${paymentId}`
        }
      };
    }
  },
  {
    method: 'POST',
    pattern: /^\/payments\/mock\/pay$/,
    handle: (request) => {
      currentUser(request);
      const db = loadDb();
      const payload = request.body as unknown as MockPaymentPayload;
      const appointment = db.appointments.find((item) => item.id === payload.appointmentId);
      if (!appointment) throw httpError(404, 'This appointment could not be found.');

      const status: PaymentStatus = payload.status === 'Paid' ? 'Paid' : 'Pending';
      appointment.payment.status = status;
      appointment.payment.paidAt = status === 'Paid' ? new Date().toISOString() : '';
      appointment.payment.transactionRef =
        status === 'Paid' ? `PAY-${appointment.id}-${Math.floor(1000 + Math.random() * 9000)}` : '';
      saveDb();

      return { paid: status === 'Paid' };
    }
  },

  // --- patient records ----------------------------------------------------
  {
    method: 'GET',
    pattern: /^\/me\/appointments$/,
    handle: (request) => {
      const user = currentUser(request);
      const db = loadDb();
      const when = request.query.when === 'past' ? 'past' : 'upcoming';
      const status = request.query.status ?? 'all';
      const today = todayISO();

      return db.appointments
        .filter((appointment) => appointment.patientId === user.id)
        .filter((appointment) =>
          when === 'upcoming' ? appointment.date >= today : appointment.date < today
        )
        .filter((appointment) =>
          status === 'all' ? true : appointment.status.toLowerCase() === status.toLowerCase()
        )
        .sort((a, b) =>
          when === 'upcoming'
            ? `${a.date} ${a.startTime}`.localeCompare(`${b.date} ${b.startTime}`)
            : `${b.date} ${b.startTime}`.localeCompare(`${a.date} ${a.startTime}`)
        )
        .map((appointment) => appointmentView(appointment, db));
    }
  },
  {
    method: 'PUT',
    pattern: /^\/appointments\/(\d+)\/cancel$/,
    handle: (request) => {
      const user = currentUser(request);
      const db = loadDb();
      const id = Number(/^\/appointments\/(\d+)\/cancel$/.exec(request.path)![1]);
      const appointment = db.appointments.find(
        (item) => item.id === id && item.patientId === user.id
      );
      if (!appointment) throw httpError(404, 'This appointment could not be found.');
      if (appointment.status === 'cancelled') return { success: true };

      appointment.status = 'cancelled';
      if (appointment.payment.status === 'Paid') {
        appointment.payment.status = 'Refunded';
      }
      saveDb();
      return { success: true };
    }
  },
  {
    method: 'GET',
    pattern: /^\/me\/prescriptions$/,
    handle: (request) => {
      const user = currentUser(request);
      const db = loadDb();
      return db.visits
        .filter((visit) => visit.patientId === user.id)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .map((visit) => ({
          id: visit.id,
          appointmentId: visit.appointmentId,
          diagnosis: visit.diagnosis,
          notes: visit.notes,
          createdAt: visit.createdAt,
          editableUntil: visit.editableUntil,
          isEditable: visit.isEditable,
          prescription: visit.prescription
        }));
    }
  }
];

function parseBody(data: unknown): Record<string, unknown> {
  if (!data) return {};
  if (typeof data === 'string') {
    try {
      const parsed = JSON.parse(data);
      return typeof parsed === 'object' && parsed !== null ? (parsed as Record<string, unknown>) : {};
    } catch {
      return {};
    }
  }
  if (typeof data === 'object') return data as Record<string, unknown>;
  return {};
}

/**
 * Axios adapter that answers every request from the demo backend.
 */
export function createMockAdapter(): AxiosAdapter {
  return async (config) => {
    const method = (config.method ?? 'get').toUpperCase();
    const rawUrl = config.url ?? '';
    const [pathPart] = rawUrl.split('?');
    const path = pathPart.replace(/^https?:\/\/[^/]+/, '').replace(/\/+$/, '') || '/';

    const query: Record<string, string> = {};
    Object.entries(config.params ?? {}).forEach(([key, value]) => {
      if (value !== undefined && value !== null) query[key] = String(value);
    });

    const headerBag = config.headers as unknown as Record<string, unknown> | undefined;
    const rawAuth = headerBag?.['Authorization'] ?? headerBag?.['authorization'];
    const headerToken =
      typeof rawAuth === 'string' ? rawAuth.replace(/^Bearer\s+/i, '') : null;

    const request: MockRequest = {
      method,
      path,
      query,
      body: parseBody(config.data),
      token: headerToken
    };

    // A little latency keeps the loading states honest.
    await delay(120 + (hashString(`${method}${path}`) % 180));

    const route = handlers.find(
      (candidate) => candidate.method === method && candidate.pattern.test(path)
    );

    if (!route) {
      throw httpError(404, `No demo endpoint matches ${method} ${path}.`);
    }

    const data = route.handle(request);

    return {
      data,
      status: 200,
      statusText: 'OK',
      headers: {},
      config,
      request: null
    } as AxiosResponse;
  };
}
