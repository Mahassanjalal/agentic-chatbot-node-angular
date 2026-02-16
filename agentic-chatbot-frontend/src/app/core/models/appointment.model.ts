export interface Appointment {
  id: string;
  date: string;
  time: string;
  purpose: string;
  department?: string;
  status: string;
  notes?: string;
  guestName?: string;
  guestEmail?: string;
}
