export interface Ticket {
  ticketNumber: string;
  subject: string;
  description: string;
  status: string;
  priority: string;
  category?: string;
  resolution?: string;
  createdAt: string;
  updatedAt: string;
}
