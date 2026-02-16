import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
} from 'typeorm';

@Entity('knowledge_documents')
export class KnowledgeDocument {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  title: string;

  @Column({ type: 'text' })
  content: string;

  @Column()
  category: string; // rules, regulations, faq, procedures, general

  @Column({ type: 'text', nullable: true })
  embedding: string; // JSON array of floats

  @Column({ type: 'text', nullable: true })
  metadata: string; // JSON string

  @Column({ default: true })
  isActive: boolean;

  @CreateDateColumn()
  createdAt: Date;
}
