import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { KnowledgeDocument } from '../rag/entities/knowledge-document.entity';
import { RagService } from '../rag/rag.service';

/**
 * Healthcare Knowledge Base Service
 * Seeds and manages healthcare-specific knowledge documents for RAG
 */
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
      this.logger.log(
        'Seeding healthcare knowledge base with initial documents...',
      );
      await this.seedHealthcareKnowledgeBase();
    }
  }

  async getRulesByCategory(category: string): Promise<any> {
    const docs = await this.docRepo.find({
      where: { category, isActive: true },
    });

    if (docs.length === 0) {
      const allDocs = await this.docRepo.find({ where: { isActive: true } });
      const filtered = allDocs.filter(
        (d) =>
          d.title.toLowerCase().includes(category.toLowerCase()) ||
          d.content.toLowerCase().includes(category.toLowerCase()),
      );

      return {
        success: filtered.length > 0,
        results: filtered.map((d) => ({
          title: d.title,
          content: d.content,
          category: d.category,
        })),
        message:
          filtered.length > 0
            ? `Found ${filtered.length} documents related to "${category}"`
            : `No information found for "${category}". Try: insurance, appointments, visiting hours, billing, or patient rights.`,
      };
    }

    return {
      success: true,
      results: docs.map((d) => ({
        title: d.title,
        content: d.content,
        category: d.category,
      })),
    };
  }

  async addDocument(
    title: string,
    content: string,
    category: string,
  ): Promise<KnowledgeDocument> {
    return this.ragService.addDocument(title, content, category);
  }

  async getAllDocuments(): Promise<KnowledgeDocument[]> {
    return this.ragService.getAllDocuments();
  }

  async deleteDocument(id: string): Promise<void> {
    return this.ragService.deleteDocument(id);
  }

  private async seedHealthcareKnowledgeBase(): Promise<void> {
    const healthcareDocuments = [
      {
        title: 'Insurance Coverage Information',
        content: `Insurance & Coverage Information:

ACCEPTED INSURANCE PLANS:
- Medicare and Medicaid
- Blue Cross Blue Shield
- United Healthcare
- Aetna
- Cigna
- Humana
- Kaiser Permanente
- Most major PPO and HMO plans

COVERAGE QUESTIONS:
- Call our billing department at 1-800-HEALTH-4 for coverage verification
- Insurance verification typically takes 24-48 hours
- Pre-authorization may be required for certain procedures
- We can provide cost estimates before your visit

OUT-OF-POCKET:
- Co-pays are due at time of service
- Payment plans available for balances over $200
- Financial assistance programs available for qualifying patients
- We accept credit cards, checks, and cash

SELF-PAY PATIENTS:
- 15% discount for payment at time of service
- Payment plans available
- Financial counselor available to discuss options`,
        category: 'insurance',
      },
      {
        title: 'Appointment Scheduling Policies',
        content: `Appointment Scheduling Information:

HOW TO SCHEDULE:
- Online through our patient portal
- Through this AI assistant
- By calling 1-800-HEALTH-2
- Walk-ins accepted at Urgent Care only

APPOINTMENT TYPES:
- New Patient Visit: 45-60 minutes (arrive 20 min early for paperwork)
- Follow-up Visit: 15-30 minutes
- Annual Physical: 45 minutes
- Specialist Consultation: 30-60 minutes
- Telehealth: Available for eligible visits

CANCELLATION POLICY:
- Please cancel at least 24 hours in advance
- Same-day cancellations may incur a $25 fee
- No-shows are recorded and may affect future scheduling
- 3 consecutive no-shows may require a conversation with our office

WHAT TO BRING:
- Valid photo ID
- Insurance card
- List of current medications
- Referral (if required by your insurance)
- Any relevant medical records

WAIT TIMES:
- We strive for minimal wait times
- Emergency cases may cause delays
- You will be notified of any significant delays`,
        category: 'appointments',
      },
      {
        title: 'Department Hours and Locations',
        content: `Department Hours & Contact Information:

MAIN FACILITY:
- Address: 123 Healthcare Blvd, Medical Center, ST 12345
- Main Line: 1-800-HEALTH-1
- Hours: Mon-Fri 8:00 AM - 6:00 PM, Sat 9:00 AM - 1:00 PM

EMERGENCY DEPARTMENT:
- OPEN 24/7, 365 days a year
- For life-threatening emergencies, call 911
- Location: Main building, Ground floor

URGENT CARE:
- Hours: 7:00 AM - 10:00 PM, 7 days a week
- Walk-ins welcome
- Average wait: 15-30 minutes
- Location: East Wing, First Floor

PRIMARY CARE / FAMILY MEDICINE:
- Hours: Mon-Fri 8:00 AM - 5:00 PM
- Phone: 1-800-HEALTH-5

SPECIALTY CLINICS:
- Cardiology: Mon-Fri 8:00 AM - 4:30 PM
- Dermatology: Mon, Wed, Fri 9:00 AM - 4:00 PM
- Orthopedics: Mon-Fri 8:00 AM - 5:00 PM
- OB/GYN: Mon-Fri 8:00 AM - 5:00 PM
- Pediatrics: Mon-Fri 8:00 AM - 6:00 PM, Sat 9:00 AM - 12:00 PM

LABORATORY:
- Hours: Mon-Fri 7:00 AM - 6:00 PM, Sat 8:00 AM - 12:00 PM
- Fasting required for some tests (no food 8-12 hours before)

PHARMACY:
- Hours: Mon-Fri 8:00 AM - 8:00 PM, Sat-Sun 9:00 AM - 5:00 PM
- Prescription refills: Call 1-800-HEALTH-6 or use patient portal`,
        category: 'facility',
      },
      {
        title: 'Patient Rights and Responsibilities',
        content: `Patient Rights & Responsibilities:

YOUR RIGHTS AS A PATIENT:
1. Receive respectful care regardless of race, religion, gender, or ability to pay
2. Know the names and roles of your healthcare providers
3. Receive complete information about your diagnosis and treatment
4. Participate in decisions about your care
5. Refuse treatment (except in emergencies)
6. Privacy and confidentiality of your medical information (HIPAA)
7. Request a copy of your medical records
8. File a complaint without fear of retaliation
9. Know the cost of services before receiving them
10. Receive emergency care without prior authorization

YOUR RESPONSIBILITIES:
1. Provide accurate health information
2. Inform us of all medications you take
3. Ask questions if you don't understand
4. Follow your treatment plan or tell us why you cannot
5. Treat staff with respect
6. Arrive on time for appointments
7. Provide current insurance information
8. Pay your bills or arrange a payment plan
9. Notify us of changes in your condition
10. Comply with facility rules and regulations

FILING A COMPLAINT:
- Patient Relations: 1-800-HEALTH-7
- Email: patientrelations@healthcare.com
- In writing to: Patient Relations, 123 Healthcare Blvd`,
        category: 'policy',
      },
      {
        title: 'Billing and Financial Services',
        content: `Billing & Financial Information:

UNDERSTANDING YOUR BILL:
- Itemized bills available upon request
- Bills typically sent 2-4 weeks after service
- Online bill pay available through patient portal
- Questions? Call 1-800-HEALTH-4

PAYMENT OPTIONS:
- Credit/Debit cards (Visa, MasterCard, Amex, Discover)
- Cash or check
- HSA/FSA cards
- Payment plans (0% interest for qualifying accounts)
- Automatic payment enrollment

FINANCIAL ASSISTANCE:
- Financial assistance available for qualifying patients
- Based on federal poverty guidelines
- Application required with income documentation
- Charity care program for those without insurance

COMMON BILLING TERMS:
- Co-pay: Fixed amount due at time of service
- Deductible: Amount you pay before insurance kicks in
- Co-insurance: Percentage you pay after deductible
- Out-of-pocket maximum: Most you'll pay in a year

INSURANCE BILLING:
- We bill your insurance directly
- Secondary insurance billed after primary
- Coordination of benefits verified before service
- Pre-authorization obtained when required

DISPUTES:
- Review your Explanation of Benefits (EOB)
- Contact billing within 60 days of statement
- Request itemized bill for review
- Appeal process available for denied claims`,
        category: 'billing',
      },
      {
        title: 'Visitor Policy and Guidelines',
        content: `Visitor Information:

GENERAL VISITING HOURS:
- General units: 8:00 AM - 8:00 PM
- ICU/CCU: 10:00 AM - 8:00 PM (limited to 2 visitors)
- Maternity: 8:00 AM - 9:00 PM (partners may stay overnight)
- Pediatrics: 24 hours (one parent may stay overnight)

VISITOR GUIDELINES:
- All visitors must check in at the front desk
- Visitor badges must be worn at all times
- Maximum 2 visitors per patient at a time
- Children under 12 need adult supervision
- Quiet hours: 10:00 PM - 6:00 AM

HEALTH REQUIREMENTS:
- Do not visit if you have cold, flu, or COVID symptoms
- Hand sanitizer use required before entering patient rooms
- Masks may be required in certain units
- Flu vaccination recommended during flu season

RESTRICTED VISITATION:
- May be imposed for patient safety
- May be required during outbreaks
- Family can request restricted visitors
- Clinical team may limit visitors for recovery

AMENITIES FOR VISITORS:
- Cafeteria: 7:00 AM - 7:00 PM
- Vending machines: 24 hours
- Gift shop: 9:00 AM - 6:00 PM
- Chapel: 24 hours
- Free WiFi throughout facility
- Waiting areas on each floor`,
        category: 'policy',
      },
      {
        title: 'Telehealth Services Guide',
        content: `Telehealth / Virtual Visit Information:

ELIGIBLE SERVICES:
- Follow-up appointments
- Medication management
- Mental health counseling
- Minor illness consultations
- Chronic disease management
- Lab result reviews
- Pre-surgery consultations

NOT SUITABLE FOR TELEHEALTH:
- Physical examinations required
- Procedures or injections
- Emergency situations
- New patient evaluations (some exceptions)

HOW TO CONNECT:
1. Schedule through patient portal or call 1-800-HEALTH-2
2. Receive email confirmation with link
3. Test your connection before appointment
4. Join 5 minutes early
5. Have insurance card ready

TECHNICAL REQUIREMENTS:
- Smartphone, tablet, or computer with camera
- Stable internet connection
- Private, quiet location
- Current web browser (Chrome, Safari, Firefox)

BILLING:
- Same co-pay as in-person visits
- Insurance coverage varies by plan
- Check with your insurance for telehealth benefits

PRESCRIPTIONS:
- Electronic prescriptions sent to your pharmacy
- Some controlled substances require in-person visit
- Pharmacy choice provided during visit`,
        category: 'services',
      },
      {
        title: 'Emergency vs Urgent Care Guide',
        content: `When to Go Where - Emergency vs Urgent Care:

⚠️ CALL 911 OR GO TO EMERGENCY FOR:
- Chest pain or pressure
- Difficulty breathing or shortness of breath
- Signs of stroke (face drooping, arm weakness, speech difficulty)
- Severe bleeding that won't stop
- Loss of consciousness
- Severe allergic reactions
- Broken bones with visible deformity
- Severe burns
- Seizures
- Suicidal thoughts or self-harm
- Drug overdose
- Severe abdominal pain
- Head injuries with confusion
- High fever (>103°F) with stiff neck

URGENT CARE IS APPROPRIATE FOR:
- Minor cuts requiring stitches
- Sprains and strains
- Minor fractures (fingers, toes)
- Mild to moderate fever
- Ear infections
- Sinus infections
- Urinary tract infections
- Pink eye
- Skin rashes (non-emergency)
- Mild asthma attacks
- Minor burns
- Flu symptoms

PRIMARY CARE IS BEST FOR:
- Annual checkups
- Vaccination
- Chronic disease management
- Prescription refills
- Non-urgent medical advice
- Routine lab work
- Referrals to specialists

REMEMBER: When in doubt, call our nurse line at 1-800-HEALTH-3 for guidance.`,
        category: 'services',
      },
      {
        title: 'Prescription and Medication Information',
        content: `Prescription & Medication Services:

PHARMACY SERVICES:
- On-site pharmacy at main facility
- Mail-order prescriptions available
- Automatic refill program
- Medication synchronization service
- Pharmacist consultations available

REFILL REQUESTS:
- Through patient portal (fastest)
- Call pharmacy directly: 1-800-HEALTH-6
- Through this AI assistant
- Allow 48-72 hours for refill processing
- Controlled substances require new prescription

MEDICATION SAFETY:
- Always review medication names before taking
- Report any allergies or reactions immediately
- Don't share prescriptions with others
- Store medications as directed
- Dispose of expired medications safely

GENERIC VS BRAND:
- Generic medications are FDA-approved equivalents
- We use generics when available unless specified
- Brand-name available upon request (may cost more)

PRIOR AUTHORIZATION:
- Some medications require insurance approval
- We handle the authorization process
- May take 3-5 business days
- Appeals available if denied

MEDICATION ASSISTANCE:
- Manufacturer patient assistance programs
- Generic alternatives discussed
- 340B pricing for eligible patients
- Discount cards for uninsured

QUESTIONS ABOUT MEDICATIONS:
- Speak with pharmacist for drug interactions
- Nurse line available for side effect concerns
- Do NOT stop medications without consulting provider`,
        category: 'services',
      },
      {
        title: 'Frequently Asked Questions - Healthcare',
        content: `Healthcare FAQs:

Q: How do I access my medical records?
A: Through our patient portal, or request in writing. Allow 5-7 business days for processing.

Q: How do I get a referral to a specialist?
A: Contact your primary care provider. Referrals are usually processed within 48 hours.

Q: What should I do if I need care after hours?
A: Call our 24/7 nurse line at 1-800-HEALTH-3, visit Urgent Care, or for emergencies call 911.

Q: How do I change my primary care provider?
A: Call 1-800-HEALTH-1 or update through the patient portal.

Q: Where do I get my lab results?
A: Results are posted to your patient portal within 3-5 days. Your provider will contact you for abnormal results.

Q: How do I request a prescription refill?
A: Through the patient portal, pharmacy, or by calling your provider's office.

Q: Do you offer payment plans?
A: Yes, 0% interest payment plans available for balances over $200. Contact billing to arrange.

Q: How do I file a complaint?
A: Contact Patient Relations at 1-800-HEALTH-7 or email patientrelations@healthcare.com.

Q: Can I bring someone to my appointment?
A: Yes, you may bring a support person. Telehealth visits can include family members virtually.

Q: What if I don't speak English?
A: Interpreter services available in 100+ languages at no cost. Notify us when scheduling.`,
        category: 'faq',
      },
      {
        title: 'COVID-19 and Infection Control Policies',
        content: `Infection Control & Safety Policies:

CURRENT PROTOCOLS:
- Hand sanitizer stations throughout facility
- Enhanced cleaning protocols in all areas
- Air filtration systems in patient areas
- Isolation rooms available as needed

WHEN TO STAY HOME:
- Fever of 100.4°F or higher
- New cough or shortness of breath
- Recently tested positive for COVID-19
- Close contact with confirmed case (check current guidelines)
- Vomiting or diarrhea

MASKING POLICY:
- Masks may be required in certain clinical areas
- Masks provided at facility entrances
- Staff may wear masks based on patient preference

TESTING SERVICES:
- COVID-19 testing available at Urgent Care
- Results typically within 24-48 hours
- Pre-procedure testing as required
- Flu testing also available

VACCINATION:
- Annual flu vaccines available
- COVID-19 boosters available
- Pneumonia vaccines for eligible patients
- Shingles vaccines available
- Schedule through patient portal or call

FOR IMMUNOCOMPROMISED PATIENTS:
- Early morning appointments available
- Private waiting areas upon request
- Telehealth options encouraged
- Enhanced precautions during visits

REPORTING EXPOSURES:
- If you develop symptoms after a visit, notify us
- Contact tracing conducted as needed
- No cost for related follow-up testing`,
        category: 'policy',
      },
      {
        title: 'Mental Health Resources',
        content: `Mental Health Support Services:

CRISIS RESOURCES (Available 24/7):
- National Suicide Prevention Lifeline: 988
- Crisis Text Line: Text HOME to 741741
- National Alliance on Mental Illness: 1-800-950-NAMI
- Our facility crisis line: 1-800-HEALTH-9

NON-EMERGENCY MENTAL HEALTH SERVICES:
- Psychiatry appointments available
- Counseling and therapy services
- Support groups (depression, anxiety, grief)
- Substance abuse programs
- Employee Assistance Program referrals

COMMONLY TREATED CONDITIONS:
- Depression and anxiety
- PTSD and trauma
- Bipolar disorder
- ADHD
- Eating disorders
- Substance use disorders
- Grief and loss
- Stress management

TELEHEALTH FOR MENTAL HEALTH:
- Video counseling sessions available
- Psychiatry appointments via telehealth
- Flexible scheduling
- Privacy protected

GETTING STARTED:
- Request referral from primary care
- Self-refer by calling 1-800-HEALTH-8
- Same-day crisis appointments available
- Insurance verification assistance provided

CONFIDENTIALITY:
- Mental health records have extra protections
- Information not shared without your consent
- Exceptions only for safety concerns

WELLNESS PROGRAMS:
- Mindfulness classes
- Stress reduction workshops
- Peer support groups
- Family counseling available`,
        category: 'services',
      },
    ];

    for (const doc of healthcareDocuments) {
      try {
        await this.ragService.addDocument(doc.title, doc.content, doc.category);
        this.logger.log(`Seeded healthcare document: ${doc.title}`);
      } catch (error) {
        this.logger.warn(
          `Seeding ${doc.title} without embedding: ${error.message}`,
        );
        const entity = this.docRepo.create({
          title: doc.title,
          content: doc.content,
          category: doc.category,
        });
        await this.docRepo.save(entity);
      }
    }

    this.logger.log('Healthcare knowledge base seeding completed');
  }
}
