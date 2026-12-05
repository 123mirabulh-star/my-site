import { AdmissionConfig, WebsiteSettings } from '../types/website';

export type AdmissionState = 'active' | 'scheduled_future' | 'expired' | 'inactive';

export interface AdmissionStatusResult {
  isOpen: boolean;
  state: AdmissionState;
  message: string;
  messageBn: string;
  startDate?: string;
  endDate?: string;
}

/**
 * Checks whether Online Admission is currently accepting applications based on:
 * 1. isPublished toggle (Active / Inactive)
 * 2. Scheduled startDate (must be on or before today if specified)
 * 3. Scheduled endDate deadline (must be on or after today if specified)
 */
export function getAdmissionStatus(
  config?: AdmissionConfig,
  settings?: WebsiteSettings
): AdmissionStatusResult {
  // Check master toggle (falls back to settings.admissionsOpen if isPublished is undefined)
  const isPublished = config?.isPublished !== undefined
    ? Boolean(config.isPublished)
    : (settings?.admissionsOpen !== false);

  const defaultClosedMsg = config?.closedMessage || 'Online admission applications are currently closed. For inquiries, please contact our admissions office.';
  const defaultClosedMsgBn = config?.closedMessageBn || 'অনলাইন ভর্তি আবেদন কার্যক্রম বর্তমানে বন্ধ রয়েছে। বিস্তারিত তথ্যের জন্য সরাসরি বিদ্যালয় অফিসে যোগাযোগ করুন।';

  if (!isPublished) {
    return {
      isOpen: false,
      state: 'inactive',
      message: defaultClosedMsg,
      messageBn: defaultClosedMsgBn,
      startDate: config?.startDate,
      endDate: config?.endDate,
    };
  }

  // Check scheduled dates using local calendar date (YYYY-MM-DD)
  const today = new Date().toISOString().split('T')[0];
  const startDate = config?.startDate?.trim();
  const endDate = config?.endDate?.trim();

  // If start date is set and today is before start date
  if (startDate && today < startDate) {
    const futureMsg = config?.closedMessage || `Online admission will open on ${startDate}. Applications are not yet accepted.`;
    const futureMsgBn = config?.closedMessageBn || `অনলাইন ভর্তি কার্যক্রম ${startDate} তারিখ থেকে শুরু হবে। নির্ধারিত সময়ের পূর্বে আবেদন গ্রহণ করা হবে না।`;
    return {
      isOpen: false,
      state: 'scheduled_future',
      message: futureMsg,
      messageBn: futureMsgBn,
      startDate,
      endDate,
    };
  }

  // If deadline (endDate) is set and today is after deadline
  if (endDate && today > endDate) {
    const expiredMsg = config?.closedMessage || `The admission application deadline (${endDate}) has passed. Online applications are now closed.`;
    const expiredMsgBn = config?.closedMessageBn || `ভর্তি আবেদনের নির্ধারিত সময়সীমা (${endDate}) অতিক্রান্ত হয়েছে। অনলাইন আবেদন বর্তমানে সমাপ্ত হয়েছে।`;
    return {
      isOpen: false,
      state: 'expired',
      message: expiredMsg,
      messageBn: expiredMsgBn,
      startDate,
      endDate,
    };
  }

  // All checks passed -> Admission is Open
  return {
    isOpen: true,
    state: 'active',
    message: '',
    messageBn: '',
    startDate,
    endDate,
  };
}
