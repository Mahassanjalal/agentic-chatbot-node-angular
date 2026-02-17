import { Injectable, NotFoundException, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Appointment } from './entities/appointment.entity';
import { AppointmentStatus } from '../common/enums';

@Injectable()
export class AppointmentsService {
  private readonly logger = new Logger(AppointmentsService.name);

  constructor(
    @InjectRepository(Appointment)
    private appointmentRepo: Repository<Appointment>,
  ) {}

  async createAppointment(data: Partial<Appointment>): Promise<any> {
    // Validate date is not in the past
    const appointmentDate = new Date(`${data.date}T${data.time}`);
    if (appointmentDate < new Date()) {
      return {
        success: false,
        message:
          'Cannot book appointments in the past. Please choose a future date and time.',
      };
    }

    // Check for conflicts
    const existing = await this.appointmentRepo.findOne({
      where: {
        date: data.date,
        time: data.time,
        status: AppointmentStatus.CONFIRMED,
      },
    });

    if (existing) {
      return {
        success: false,
        message: `There is already an appointment booked at ${data.time} on ${data.date}. Please choose another time slot.`,
      };
    }

    const appointment = this.appointmentRepo.create({
      ...data,
      status: AppointmentStatus.PENDING,
    });

    const saved = await this.appointmentRepo.save(appointment);

    return {
      success: true,
      data: {
        id: saved.id,
        date: saved.date,
        time: saved.time,
        purpose: saved.purpose,
        department: saved.department,
        status: saved.status,
      },
      message: `Appointment booked successfully for ${data.date} at ${data.time}. Your appointment ID is ${saved.id}. Status: Pending confirmation.`,
    };
  }

  async getAppointment(id: string): Promise<any> {
    const appointment = await this.appointmentRepo.findOne({ where: { id } });
    if (!appointment) {
      return { success: false, message: 'Appointment not found' };
    }
    return {
      success: true,
      data: {
        id: appointment.id,
        date: appointment.date,
        time: appointment.time,
        purpose: appointment.purpose,
        department: appointment.department,
        status: appointment.status,
        notes: appointment.notes,
      },
      message: `Appointment on ${appointment.date} at ${appointment.time} - Status: ${appointment.status}`,
    };
  }

  async getUserAppointments(userId: string): Promise<any> {
    const appointments = await this.appointmentRepo.find({
      where: { userId },
      order: { date: 'DESC' },
    });

    return {
      success: true,
      data: appointments.map((a) => ({
        id: a.id,
        date: a.date,
        time: a.time,
        purpose: a.purpose,
        status: a.status,
        department: a.department,
      })),
      message: `Found ${appointments.length} appointment(s)`,
    };
  }

  async cancelAppointment(id: string, reason?: string): Promise<any> {
    const appointment = await this.appointmentRepo.findOne({ where: { id } });
    if (!appointment) {
      return { success: false, message: 'Appointment not found' };
    }

    if (appointment.status === AppointmentStatus.CANCELLED) {
      return { success: false, message: 'Appointment is already cancelled' };
    }

    appointment.status = AppointmentStatus.CANCELLED;
    appointment.notes = reason
      ? `${appointment.notes || ''}\nCancellation reason: ${reason}`
      : appointment.notes;
    await this.appointmentRepo.save(appointment);

    return {
      success: true,
      message: `Appointment on ${appointment.date} at ${appointment.time} has been cancelled successfully.`,
    };
  }

  async findAll(): Promise<Appointment[]> {
    return this.appointmentRepo.find({ order: { date: 'DESC' } });
  }

  async confirm(id: string): Promise<Appointment> {
    const appointment = await this.appointmentRepo.findOne({ where: { id } });
    if (!appointment) throw new NotFoundException('Appointment not found');
    appointment.status = AppointmentStatus.CONFIRMED;
    return this.appointmentRepo.save(appointment);
  }
}
