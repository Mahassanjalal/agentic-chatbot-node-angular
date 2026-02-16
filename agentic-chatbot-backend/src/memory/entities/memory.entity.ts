import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
} from 'typeorm';

@Entity('memories')
export class Memory {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  userId: string;

  @Column()
  type: string; // short_term, long_term

  @Column()
  key: string;

  @Column({ type: 'text' })
  value: string;

  @Column({ nullable: true })
  category: string; // preferences, facts, context, interactions

  @Column({ type: 'float', default: 1.0 })
  importance: number;

  @Column({ nullable: true })
  expiresAt: Date;

  @CreateDateColumn()
  createdAt: Date;
}
