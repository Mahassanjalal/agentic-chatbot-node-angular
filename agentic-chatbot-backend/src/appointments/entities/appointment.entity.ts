import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { User } from '../../users/entities/user.entity';
import { AppointmentStatus } from '../../common/enums';

@Entity('appointments')
export class Appointment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ nullable: true })
  userId: string;

  @Column({ nullable: true })
  guestName: string;

  @Column({ nullable: true })
  guestEmail: string;

  @Column({ nullable: true })
  guestPhone: string;

  @Column()
  date: string; // YYYY-MM-DD

  @Column()
  time: string; // HH:mm

  @Column({ nullable: true })
  endTime: string; // HH:mm

  @Column()
  purpose: string;

  @Column({ type: 'text', nullable: true })
  notes: string;

  @Column({ type: 'varchar', default: AppointmentStatus.PENDING })
  status: AppointmentStatus;

  @Column({ nullable: true })
  department: string;

  @Column({ nullable: true })
  assignedTo: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @ManyToOne(() => User, (user) => user.appointments, {
    nullable: true,
    onDelete: 'SET NULL',
  })
  @JoinColumn({ name: 'userId' })
  user: User;
}
