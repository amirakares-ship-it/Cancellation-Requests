import type { CancellationRecord } from './cancellationsProcessor';
import {
  formatCommitteeWithYear, getDetailedStatus, getRejectionReason, toInputDateStr,
} from '../utils';

/**
 * Converts a request exactly like the system's Excel export ("تسويات العضويات الملغاة")
 * does, so the analytics pages show the same numbers as the exported sheet.
 */
const num = (v: unknown): number => {
  if (typeof v === 'number') return isFinite(v) ? v : 0;
  const n = parseFloat(String(v ?? '').replace(/,/g, ''));
  return isNaN(n) ? 0 : n;
};

export function requestToRecord(r: any, idx: number): CancellationRecord {
  const rejected =
    r.result === 'Rejected' || r.status === 'Rejected' || r.firstManagerApproved === false || r.sectorManagerApproved === false;
  return {
    seq: String(idx + 1),
    membershipId: String(r.membershipNumber ?? ''),
    memberName: '', // personal data is not sent to the analytics pages
    subscriptionDate: toInputDateStr(r.subscriptionDate),
    requestDate: toInputDateStr(r.requestDate),
    periodDays: r.days === undefined || r.days === null ? null : num(r.days),
    periodClass: r.type || '',
    membershipType: r.membershipType || '',
    club: r.club || '',
    paymentMethod: r.paymentMethod || '',
    currency: r.currency || 'جم',
    reason: r.cancellationReason || r.reasons || '',
    reasonDetail: r.cancellationReasonDetail || r.detailedReason || '',
    committeeDecision: r.result === 'Accepted' ? 'موافق' : r.result === 'Rejected' ? 'مرفوض' : 'قيد النظر',
    rejectionReason: rejected ? getRejectionReason(r) || '' : '',
    committeeNo: formatCommitteeWithYear(r.committeeNo, r.committeeYear, r.approvalDate || r.requestDate || r.createdAt) === '—'
      ? ''
      : formatCommitteeWithYear(r.committeeNo, r.committeeYear, r.approvalDate || r.requestDate || r.createdAt),
    approvalDate: r.approvalDate ? toInputDateStr(r.approvalDate) : '',
    refundTotal: num(r.refundAmount), // text such as "في انتظار المديونية" counts as 0
    refundCompanies: num(r.refundToClient), // "Not Required" counts as 0
    status: getDetailedStatus(r),
    statusDate: r.statusDate ? toInputDateStr(r.statusDate) : r.approvalDate ? toInputDateStr(r.approvalDate) : '',
    exception: r.isException ? (r.exceptions ? `نعم - ${r.exceptions}` : 'نعم') : (r.exceptions || ''),
    exceptionType: r.exceptionType || '',
    seller: r.salesPerson || '',
    benefitFees: num(r.usageFee),
    adminFees: num(r.adminFees),
    visaFees: num(r.visaFees2Percent),
  } as unknown as CancellationRecord;
}

export const requestsToRecords = (list: any[]): CancellationRecord[] => list.map(requestToRecord);
