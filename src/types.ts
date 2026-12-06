export type UserRole = 'admin' | 'club' | 'first_manager' | 'sector_manager' | 'international_user';

export interface User {
  id: string;
  username: string;
  name: string;
  role: UserRole;
  club?: string; // For club users
  signatureUrl?: string; // For sector manager
  firstLogin: boolean;
  passwordChanged: boolean;
  allowedPages?: string[]; // Custom assigned pages/tabs for this user
}

export interface Dropdowns {
  clubs: string[];
  membershipTypes: string[];
  paymentMethods: string[];
  cancellationReasons: string[];
  cancellationStatuses?: string[];
  committeeResults?: string[];
  exceptions?: string[];
  currencies?: string[];
  [key: string]: any;
}

export interface CustomField {
  id: string;
  key: string;
  label: string;
  type: 'text' | 'number' | 'date' | 'select' | 'checkbox' | 'formula';
  formulaExpression?: string;
  options?: string[];
  section: 'member' | 'financial' | 'fees' | 'cancellation' | 'notes';
  showInPrint: boolean;
  printSection: 'main_table' | 'member_summary' | 'exceptions' | 'footer';
  showInExport: boolean;
  order: number;
  defaultValue?: string;
}

export interface CancellationRequest {
  id: number; // Serial No. (م)
  customValues?: Record<string, any>; // Dynamic custom fields values
  membershipNumber: string; // رقم العضوية
  memberName: string; // اسم العضو
  loanUnderName?: string; // القرض بإسم
  nationalId: string; // الرقم القومى
  externalId: string; // External Id (رقم العميل)
  mobileNumber?: string; // رقم الموبايل (11 digit)
  subscriptionDate: string; // تاريخ الاشتراك (YYYY-MM-DD)
  requestDate: string; // تاريخ الطلب (YYYY-MM-DD)
  days: number; // Days (Calculated)
  type: string; // Type (Calculated, e.g., 'اقل من 3 شهور' or 'X سنة')
  membershipType: string; // Smart / Regular / International
  club: string; // النادى
  paymentMethod: string; // طريقة الدفع
  accountNumber?: string; // رقم الحساب (for ABK)
  documents: string; // المستندات
  cancellationReason: string; // سبب الالغاء
  cancellationReasonDetail: string; // سبب بالتفصيل
  committeeNo?: string; // رقم اللجنة
  committeeYear?: string; // سنة اللجنة
  approvalDate?: string; // تاريخ الاعتماد
  currency?: string; // العملة (جم / ريال سعودى / دولار)
  
  // Financial Fields
  subscriptionValue: number; // قيمة الاشتراك = قيمة التحويلة + نقدا + فيزا + الشيكات الغير مسددة
  transferValue: number; // قيمة التحويلة
  cashAmount: number; // نقدا
  visaAmount: number; // فيزا
  advancePaid: number; // مبلغ المقدم = نقدا + فيزا
  checksPaid: number; // الشيكات المسددة
  checksUnpaid: number; // الشيكات الغير مسددة
  annualRenewalDue: number; // التجديد المستحق
  
  // Deductions & Calculations
  adminFees: number; // مصاريف إدارية
  usageFee: number; // مقابل الانتفاع
  visaFees2Percent: number; // مصاريف فيزا 2%
  discountAmount: number; // مبلغ الخصم
  debtABKCompanies: number; // مديونية ABK+Companies
  debtEnteredDate?: string; // تاريخ إدخال المديونية على السيستم (يدوي أو شيت إكسل) -- يُسجَّل تلقائيًا أول مرة فقط
  refundAmount: number | string; // Refund Amount (Calculated or waiting message)
  refundToClient: number | string | 'Not Required'; // رد للعميل (Companies only)
  abkDebtDifference: number | string | 'Not Required'; // فرق مديونية ABK (ABK only)
  
  // Status Tracking
  result: 'Pending' | 'Rejected' | 'Accepted';
  status: 'Pending' | 'Cancelled' | 'Revoked' | 'Deletion' | 'Rejected';
  statusDate?: string; // Required for Cancelled/Revoked/Deletion/Rejected
  systemStatus?: string; // Excel upload reconciliation status
  actualRefund?: number; // Refund
  memberRefund?: number; // Member portion of refund
  salesPerson: string; // Sales Person
  clubNote?: string; // Club Note
  adminNote?: string; // Admin Note
  rejectionReason?: string; // سبب الرفض
  rejectionNote?: string; // ملاحظات الرفض
  isException?: boolean; // الاستثناء
  exceptions?: string; // تفاصيل الاستثناء
  exceptionType?: string; // نوع الاستثناء (لو أكتر من نوع: مجموعين بـ " + ")
  exceptionTypes?: string[]; // أنواع الاستثناء كقائمة (نفس القيم)
  adminFeesOverride?: number; // تعديل يدوي / استثناء للمصاريف الإدارية
  usageFeeOverride?: number; // تعديل يدوي / استثناء لمقابل الانتفاع
  visaFeeOverride?: number; // تعديل يدوي / استثناء لمصاريف الفيزا
  requestYear: number; // Calculated from requestDate
  refundYear?: number; // Year of Status Date when Status = Cancelled/Deletion
  type2: 'Less 3 months' | 'Over 3 months'; // Days <= 90 vs Days > 90
  shortTermOverride?: boolean; // استثناء: معاملة الطلب كمدة قصيرة (أقل من شهر / 3 شهور) مهما كانت الأيام
  
  // Workflow flags
  receiptReceived: boolean;
  receiptReceivedDate?: string;
  // Manual "Check": marks that this specific membership's memo was sent to
  // Financial Admin, with an editable date. Independent of `status` (the
  // overall Cancelled/Revoked/Pending lifecycle) so it can be toggled
  // freely without affecting cancellation status logic.
  financeMemoSentDate?: string | null;
  // Which memo form was active when the memo was marked as sent to Finance
  // -- lets exports (e.g. "ساركي") flag "فرق عضوية" sends distinctly in the
  // "طريقة الدفع" column.
  financeMemoFormType?: 'companies' | 'international' | 'normal' | 'diff' | null;
  checkReadyForPickup?: boolean; // Set once a matching row appears in "شيكات جاهزة للاستلام"
  financeMemoSentExceptionNote?: string; // سبب الاستثناء لو اتبعتت المذكرة قبل اعتماد اللجنة
  approvalSentToFirstManager?: boolean;
  firstManagerApproved?: boolean | null;
  firstManagerComments?: string;
  firstManagerDecisionDate?: string;
  firstManagerPdfUrl?: string; // Attached PDF base64 / data URL
  firstManagerPdfName?: string; // PDF file name
  firstManagerPdfSize?: number; // PDF file size in bytes
  firstManagerSendNotes?: string; // Admin notes sent with PDF
  firstManagerSentAt?: string; // Date & time when admin sent request to first manager
  firstManagerSentBy?: string; // Name of admin who sent the request
  approvalSentToSectorManager?: boolean;
  sectorManagerApproved?: boolean | null;
  sectorManagerComments?: string;
  sectorManagerSignature?: string; // Stamped signature image data URL
  reviewed?: boolean; // Admin reviewed flag
  attachments?: RequestAttachment[]; // Attached cancellation forms, PDFs, receipts, IDs
}

// A club (or admin) asking the finance team to actually send out a
// member's checks -- either the "شيك المقدم" (advance) checks or the
// "الشيكات البنكية" (bank) checks. Created by clicking the send icon next
// to a row in the checks page; decided (accept/reject) by the admin from
// the "إرسال شيكات" review page.
export interface SendChecksRequest {
  id: string;
  requestId: number;
  checkType: 'advance' | 'bank' | 'inquiry';
  status: 'pending' | 'accepted' | 'rejected';
  requestedBy: string;
  requestedByName: string;
  requestedByRole: string;
  requestedAt: string;
  decidedBy?: string;
  decidedByName?: string;
  decidedAt?: string;
  rejectionReason?: string;
}

// Who the "ارسال شيكات" email goes to for each check type -- editable by
// the admin from the "إرسال شيكات" page.
export interface SendChecksRecipient {
  name: string;
  email: string;
}

export interface RequestAttachment {
  id: string;
  fileName: string;
  fileType: string; // "image/jpeg", "image/png", "application/pdf", etc.
  fileSize: number;
  fileData: string; // base64 / data URL
  uploadedAt: string;
  uploadedBy: string;
  uploaderName?: string;
  uploaderRole?: string;
  uploaderClub?: string;
  category: string;
  notes?: string;
  isLocked?: boolean;
}

export interface AuditLog {
  id: string;
  username: string;
  name: string;
  role: string;
  action: string;
  details: string;
  timestamp: string;
  requestId?: number;
}

export interface EmailLog {
  id: string;
  sender: string;
  recipient: string;
  subject: string;
  body: string;
  sentAt: string;
  requestId?: number;
  type: string;
}

export interface Committee {
  id: string;
  number: string;
  year: string;
  status: 'open' | 'closed';
  approvalDate?: string;
}

export interface DebtImportBatchRow {
  membershipNumber: string;
  loanUnderName?: string;
  nationalId?: string;
  paymentMethod?: string;
  debtAmount: number;
  previousDebtAmount?: number; // القيمة قبل هذه الدفعة، لإتاحة التراجع/الحذف
}

export interface DebtImportBatch {
  id: string;
  paymentMethod: string; // اسم الشركة/البنك المختار قبل الرفع
  committeeNo: string;
  committeeYear?: string;
  uploadedAt: string;
  uploadedBy: string;
  rows: DebtImportBatchRow[];
}
