import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { KnowledgeDocument } from '../rag/entities/knowledge-document.entity';
import { RagService } from '../rag/rag.service';

@Injectable()
export class KnowledgeBaseService implements OnModuleInit {
  private readonly logger = new Logger(KnowledgeBaseService.name);

  constructor(
    @InjectRepository(KnowledgeDocument)
    private docRepo: Repository<KnowledgeDocument>,
    private ragService: RagService,
  ) {}

  async onModuleInit() {
    const count = await this.docRepo.count();
    if (count === 0) {
      this.logger.log('Seeding knowledge base with initial documents...');
      await this.seedKnowledgeBase();
    }
  }

  async getRulesByCategory(category: string): Promise<any> {
    const docs = await this.docRepo.find({
      where: { category, isActive: true },
    });

    if (docs.length === 0) {
      // Try broader search
      const allDocs = await this.docRepo.find({
        where: { isActive: true },
      });
      const filtered = allDocs.filter(
        (d) =>
          d.title.toLowerCase().includes(category.toLowerCase()) ||
          d.content.toLowerCase().includes(category.toLowerCase()),
      );

      return {
        success: filtered.length > 0,
        results: filtered.map((d) => ({ title: d.title, content: d.content, category: d.category })),
        message: filtered.length > 0
          ? `Found ${filtered.length} documents related to "${category}"`
          : `No specific rules found for category "${category}". Try asking about: attendance, leave, conduct, safety, or general policies.`,
      };
    }

    return {
      success: true,
      results: docs.map((d) => ({ title: d.title, content: d.content, category: d.category })),
      message: `Found ${docs.length} documents in category "${category}"`,
    };
  }

  async addDocument(title: string, content: string, category: string): Promise<KnowledgeDocument> {
    return this.ragService.addDocument(title, content, category);
  }

  async getAllDocuments(): Promise<KnowledgeDocument[]> {
    return this.ragService.getAllDocuments();
  }

  async deleteDocument(id: string): Promise<void> {
    return this.ragService.deleteDocument(id);
  }

  private async seedKnowledgeBase(): Promise<void> {
    const documents = [
      {
        title: 'Attendance Policy',
        content: `Organization Attendance Policy:
1. All employees must maintain a minimum 95% attendance rate.
2. Working hours are 9:00 AM to 6:00 PM, Monday through Friday.
3. Late arrivals (after 9:15 AM) are recorded and 3 late arrivals equal one absence.
4. Employees must notify their supervisor at least 1 hour before shift if unable to attend.
5. Remote work is allowed up to 2 days per week with manager approval.
6. Flex hours are available: employees can start between 8:00 AM and 10:00 AM with corresponding end times.
7. Time tracking is mandatory through the organization's time management system.`,
        category: 'rules',
      },
      {
        title: 'Leave Policy',
        content: `Leave Policy Overview:
1. Annual Leave: 20 days per year, accrued monthly. Must be requested 2 weeks in advance.
2. Sick Leave: 12 days per year. Medical certificate required for 3+ consecutive days.
3. Personal Leave: 5 days per year for personal matters.
4. Maternity Leave: 16 weeks paid leave.
5. Paternity Leave: 4 weeks paid leave.
6. Bereavement Leave: 5 days for immediate family, 3 days for extended family.
7. Unpaid Leave: Available after exhausting paid leave, requires HR approval.
8. Leave cannot be carried over more than 5 days to the next year.
9. Leave requests through the HR portal or by contacting HR directly.`,
        category: 'rules',
      },
      {
        title: 'Code of Conduct',
        content: `Organization Code of Conduct:
1. Professional behavior is expected at all times in the workplace.
2. Harassment, discrimination, or bullying of any kind is strictly prohibited.
3. Dress code: Business casual Monday-Thursday, casual Friday.
4. Confidential information must not be shared outside the organization.
5. Use of organization resources for personal purposes is limited.
6. Social media posts about the organization require PR department approval.
7. Conflicts of interest must be disclosed to management.
8. Gifts from vendors/clients exceeding $50 must be reported.
9. Violations may result in disciplinary action up to and including termination.`,
        category: 'regulations',
      },
      {
        title: 'IT Security Policy',
        content: `IT Security Guidelines:
1. Passwords must be at least 12 characters with uppercase, lowercase, numbers, and symbols.
2. Passwords must be changed every 90 days.
3. Two-factor authentication is required for all systems.
4. Personal devices connecting to the network must have approved security software.
5. Suspicious emails should be reported to security@organization.com.
6. USB drives and external storage are prohibited without IT approval.
7. VPN must be used when accessing organization resources remotely.
8. Software installations require IT department approval.
9. Data backup is performed daily; employees should save work to network drives.`,
        category: 'regulations',
      },
      {
        title: 'Appointment Booking Information',
        content: `How to Book Appointments:
1. Appointments can be booked through our AI chatbot or the online portal.
2. Available departments: HR, IT Support, Finance, Legal, Management, Health & Safety.
3. Appointment slots are available Monday-Friday, 9:00 AM to 5:00 PM.
4. Each appointment slot is 30 minutes.
5. Cancellations must be made at least 24 hours in advance.
6. No-shows for 3 consecutive appointments may result in booking restrictions.
7. Guest visitors can book appointments with a valid email and phone number.
8. Priority appointments are available for urgent matters.`,
        category: 'procedures',
      },
      {
        title: 'Ticket System Guide',
        content: `Support Ticket System:
1. Tickets can be created through the chatbot, email, or the support portal.
2. Ticket priorities: Low (5 business days), Medium (3 business days), High (1 business day), Critical (4 hours).
3. Categories: IT Issues, HR Queries, Facilities, Finance, General Inquiry.
4. Ticket updates are sent via email notification.
5. Unresolved tickets are automatically escalated after the SLA period.
6. Users can check ticket status using their ticket number (TKT-XXXX).
7. Closed tickets can be reopened within 7 days if the issue recurs.`,
        category: 'procedures',
      },
      {
        title: 'FAQ - Common Questions',
        content: `Frequently Asked Questions:
Q: How do I reset my password?
A: Visit the IT portal or contact IT support. You can also use the "Forgot Password" link on the login page.

Q: How do I apply for leave?
A: Submit a leave request through the HR portal or contact HR directly.

Q: What is the reimbursement process?
A: Submit expense reports through the Finance portal within 30 days with receipts attached.

Q: How do I report a workplace issue?
A: Contact HR directly, use the anonymous feedback form, or create a ticket through the chatbot.

Q: What are the parking facilities?
A: Free parking is available in Lot A and B. Electric vehicle charging stations in Lot A.

Q: How do I access the organization's benefits?
A: Login to the Benefits portal or contact HR for enrollment assistance.`,
        category: 'faq',
      },
      {
        title: 'Health and Safety Guidelines',
        content: `Health and Safety Policy:
1. Emergency exits are located on each floor - familiarize yourself with the nearest exit.
2. Fire drills are conducted quarterly. Participation is mandatory.
3. First aid kits are located in the kitchen area on each floor.
4. Report any safety hazards immediately to the Facilities team.
5. Ergonomic assessments are available upon request through HR.
6. The organization provides annual health checkups for all employees.
7. Mental health support is available through our Employee Assistance Program (EAP).
8. COVID-19 protocols: Stay home if symptomatic, sanitization stations available throughout.
9. Incident reports must be filed within 24 hours of any workplace injury.`,
        category: 'regulations',
      },
    ];

    for (const doc of documents) {
      try {
        await this.ragService.addDocument(doc.title, doc.content, doc.category);
        this.logger.log(`Seeded: ${doc.title}`);
      } catch (error) {
        // If embedding fails, save without embedding
        this.logger.warn(`Seeding ${doc.title} without embedding: ${error.message}`);
        const entity = this.docRepo.create({
          title: doc.title,
          content: doc.content,
          category: doc.category,
        });
        await this.docRepo.save(entity);
      }
    }

    this.logger.log('Knowledge base seeding completed');
  }
}
