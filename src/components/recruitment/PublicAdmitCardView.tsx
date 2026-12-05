import React, { useState, useEffect } from 'react';
import {
  Download,
  Printer,
  Search,
  CheckCircle2,
  AlertCircle,
  FileText,
  Calendar,
  Clock,
  MapPin,
  User,
  ShieldCheck,
  ArrowLeft,
  ArrowRight,
  ExternalLink,
  HelpCircle,
  Info
} from 'lucide-react';
import QRCode from 'qrcode';
import { AppDatabase } from '../../services/storage';
import { JobApplication, JobAdmitCard } from '../../types/recruitment';

interface PublicAdmitCardViewProps {
  db: AppDatabase;
  onNavigateToApply?: () => void;
  onBackToWebsite?: () => void;
}

export const PublicAdmitCardView: React.FC<PublicAdmitCardViewProps> = ({
  db,
  onNavigateToApply,
  onBackToWebsite
}) => {
  const [trackingId, setTrackingId] = useState<string>('');
  const [phoneOrDob, setPhoneOrDob] = useState<string>('');
  const [isSearching, setIsSearching] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string>('');

  // Result state
  const [resultState, setResultState] = useState<{
    status: 'published' | 'unpublished' | 'pending' | 'rejected' | null;
    message?: string;
    application?: JobApplication | any;
    admitCard?: JobAdmitCard | any;
  }>({
    status: null
  });

  const [qrCodeDataUrl, setQrCodeDataUrl] = useState<string>('');

  // Generate QR code when admit card is retrieved
  useEffect(() => {
    if (resultState.status === 'published' && resultState.admitCard && resultState.application) {
      QRCode.toDataURL(JSON.stringify({
        roll: resultState.admitCard.examRollNo,
        tracking: resultState.application.trackingId,
        name: resultState.application.fullNameEn,
        post: resultState.application.postAppliedFor,
        date: resultState.admitCard.examDate,
        time: resultState.admitCard.examTime,
        center: resultState.admitCard.examCenter
      }), { width: 140, margin: 1 })
        .then(url => setQrCodeDataUrl(url))
        .catch(() => setQrCodeDataUrl(''));
    }
  }, [resultState]);

  const handleLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');
    setResultState({ status: null });

    const cleanTracking = trackingId.trim().toUpperCase();
    const cleanContact = phoneOrDob.trim();

    if (!cleanTracking || !cleanContact) {
      setErrorMessage('Please enter both your Applicant Tracking ID and Mobile Number or Date of Birth.');
      return;
    }

    setIsSearching(true);

    try {
      const response = await fetch('/api/recruitment/admit-card/lookup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          trackingId: cleanTracking,
          phone: cleanContact,
          dateOfBirth: cleanContact
        })
      });

      const resData = await response.json();

      if (!response.ok) {
        setErrorMessage(resData.error || 'No matching record found with the provided details.');
        return;
      }

      if (resData.status === 'rejected') {
        setResultState({
          status: 'rejected',
          message: resData.message,
          application: resData.application
        });
      } else if (!resData.isPublished) {
        setResultState({
          status: 'unpublished',
          message: resData.message,
          application: resData.application
        });
      } else if (resData.isPublished && resData.admitCard) {
        setResultState({
          status: 'published',
          application: resData.application,
          admitCard: resData.admitCard
        });
      } else {
        setResultState({
          status: 'pending',
          message: resData.message,
          application: resData.application
        });
      }
    } catch (err: any) {
      setErrorMessage('Network connection error: ' + err.message);
    } finally {
      setIsSearching(false);
    }
  };

  // Print Official Admit Card
  const handlePrintAdmitCard = () => {
    if (!resultState.admitCard || !resultState.application) return;
    const printWindow = window.open('', '_blank');
    if (!printWindow) return;

    const { application, admitCard } = resultState;
    const instructionsList = (admitCard.instructions || '')
      .split('\n')
      .filter((s: string) => s.trim().length > 0)
      .map((s: string) => `<li>${s}</li>`)
      .join('');

    printWindow.document.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>Recruitment Admit Card - Roll ${admitCard.examRollNo}</title>
          <style>
            body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; font-size: 11px; margin: 25px; color: #0f172a; line-height: 1.4; }
            .admit-container { max-width: 680px; margin: 0 auto; border: 2px solid #1e1b4b; padding: 20px; border-radius: 8px; position: relative; }
            .header { text-align: center; border-bottom: 2px solid #1e1b4b; padding-bottom: 10px; margin-bottom: 12px; }
            .school-name { font-size: 20px; font-weight: 900; text-transform: uppercase; color: #1e1b4b; margin: 0; }
            .school-sub { font-size: 10.5px; color: #475569; margin: 3px 0 0; }
            .title-badge { display: inline-block; background: #1e1b4b; color: #ffffff; padding: 4px 16px; font-weight: 800; border-radius: 4px; font-size: 13px; margin-top: 8px; letter-spacing: 0.5px; }
            .identity-strip { display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 12px; gap: 15px; }
            .info-table { flex: 1; border-collapse: collapse; }
            .info-table td { padding: 4px 6px; font-size: 11px; vertical-align: top; }
            .info-table td.lbl { width: 140px; font-weight: bold; color: #334155; }
            .photo-frame { width: 95px; height: 115px; border: 2px solid #1e1b4b; border-radius: 6px; overflow: hidden; background: #f8fafc; text-align: center; shrink-0; }
            .photo-frame img { width: 100%; height: 100%; object-fit: cover; }
            .roll-box { background: #f1f5f9; border: 1.5px dashed #1e1b4b; padding: 8px 12px; border-radius: 6px; margin-bottom: 12px; display: flex; justify-content: space-between; align-items: center; }
            .roll-num { font-size: 18px; font-family: monospace; font-weight: 900; color: #1e1b4b; }
            .exam-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 6px; padding: 8px 12px; margin-bottom: 12px; font-size: 11px; }
            .exam-item strong { color: #1e1b4b; display: block; font-size: 10px; text-transform: uppercase; }
            .rules-box { border-top: 1px solid #cbd5e1; padding-top: 8px; font-size: 9.5px; color: #334155; margin-bottom: 15px; }
            .rules-box h4 { margin: 0 0 4px; font-size: 10.5px; text-transform: uppercase; color: #1e1b4b; }
            .rules-box ol { margin: 0; padding-left: 18px; }
            .rules-box li { margin-bottom: 2px; }
            .signatures { display: flex; justify-content: space-between; align-items: flex-end; margin-top: 35px; padding: 0 20px; }
            .sig-block { text-align: center; width: 160px; font-size: 10px; font-weight: bold; }
            .sig-line { border-top: 1px solid #0f172a; padding-top: 4px; margin-top: 30px; }
            @media print {
              body { margin: 5mm; }
              @page { size: portrait; margin: 5mm; }
            }
          </style>
        </head>
        <body>
          <div class="admit-container">
            <div class="header">
              <h1 class="school-name">${db.schoolSettings.nameEn || 'Institutional Authority'}</h1>
              <div class="school-sub">${db.schoolSettings.address || ''} | EIIN: ${db.schoolSettings.eiin || 'N/A'}</div>
              <div class="title-badge">RECRUITMENT EXAMINATION ADMIT CARD</div>
            </div>

            <div class="roll-box">
              <div>
                <span style="font-size: 10px; font-weight: bold; color: #64748b; text-transform: uppercase; display: block;">Exam Roll Number</span>
                <span class="roll-num">${admitCard.examRollNo}</span>
              </div>
              <div style="text-align: right;">
                <span style="font-size: 10px; font-weight: bold; color: #64748b; text-transform: uppercase; display: block;">Tracking ID</span>
                <span style="font-family: monospace; font-size: 13px; font-weight: bold; color: #334155;">${application.trackingId}</span>
              </div>
            </div>

            <div class="identity-strip">
              <table class="info-table">
                <tr>
                  <td class="lbl">Post Applied For:</td>
                  <td><strong style="color: #1e1b4b; font-size: 12px;">${application.postAppliedFor}</strong></td>
                </tr>
                <tr>
                  <td class="lbl">Candidate's Full Name:</td>
                  <td><strong>${application.fullNameEn}</strong> ${application.fullNameBn ? `(${application.fullNameBn})` : ''}</td>
                </tr>
                <tr>
                  <td class="lbl">Father's Name:</td>
                  <td>${application.fatherName}</td>
                </tr>
                <tr>
                  <td class="lbl">Mother's Name:</td>
                  <td>${application.motherName}</td>
                </tr>
                <tr>
                  <td class="lbl">Date of Birth:</td>
                  <td>${application.dateOfBirth} | Gender: ${application.gender}</td>
                </tr>
                <tr>
                  <td class="lbl">NID / Birth Reg No:</td>
                  <td style="font-family: monospace; font-weight: bold;">${application.nidOrBirthReg}</td>
                </tr>
                <tr>
                  <td class="lbl">Contact Mobile:</td>
                  <td style="font-family: monospace;">${application.phone}</td>
                </tr>
              </table>

              <div class="photo-frame">
                ${application.photoUrl ? `<img src="${application.photoUrl}" alt="Photo" />` : '<span style="font-size: 10px; color: #999;">Photo</span>'}
              </div>
            </div>

            <div class="exam-grid">
              <div class="exam-item">
                <strong>Examination Date</strong>
                <span style="font-size: 12px; font-weight: bold;">${admitCard.examDate}</span>
              </div>
              <div class="exam-item">
                <strong>Examination Time</strong>
                <span style="font-size: 12px; font-weight: bold;">${admitCard.examTime}</span>
              </div>
              <div class="exam-item" style="grid-column: span 2;">
                <strong>Exam Center & Room</strong>
                <span style="font-size: 12px; font-weight: bold; color: #1e1b4b;">${admitCard.examCenter}</span>
              </div>
            </div>

            <div class="rules-box">
              <h4>Candidate Instructions & Examination Rules:</h4>
              <ol>
                ${instructionsList || '<li>Candidates must bring this original printed admit card to the examination hall.</li><li>No electronic devices, cellphones, or bags are permitted inside the hall.</li><li>Report at least 30 minutes prior to exam commencement.</li>'}
              </ol>
            </div>

            <div class="signatures">
              <div class="sig-block">
                ${application.signatureUrl ? `<img src="${application.signatureUrl}" style="max-height: 35px; max-width: 120px; object-fit: contain;" />` : ''}
                <div class="sig-line">Candidate's Signature</div>
              </div>

              <div class="sig-block">
                ${qrCodeDataUrl ? `<img src="${qrCodeDataUrl}" style="width: 50px; height: 50px;" />` : ''}
                <div style="font-size: 8px; color: #64748b;">Official Verification</div>
              </div>

              <div class="sig-block">
                <div class="sig-line">Convener / Principal<br />Recruitment Board</div>
              </div>
            </div>
          </div>
          <script>
            window.onload = function() { window.print(); };
          </script>
        </body>
      </html>
    `);
    printWindow.document.close();
  };

  return (
    <div className="min-h-screen bg-slate-50 py-8 px-4 sm:px-6 lg:px-8 font-sans">
      <div className="max-w-4xl mx-auto space-y-6">
        {/* Navigation & Breadcrumbs */}
        <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-4 rounded-2xl shadow-xs border border-slate-200">
          <div className="flex items-center gap-3">
            {onBackToWebsite && (
              <button
                type="button"
                onClick={onBackToWebsite}
                className="p-2 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-xl transition cursor-pointer"
                title="Return to Public Website"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
            )}
            <div>
              <div className="flex items-center gap-2">
                <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-amber-100 text-amber-900 uppercase tracking-wider">
                  Admit Card Download Portal
                </span>
                <span className="text-slate-300">•</span>
                <span className="text-xs text-slate-500 font-medium">Session 2026</span>
              </div>
              <h1 className="text-lg sm:text-xl font-black text-slate-900 tracking-tight mt-0.5">
                Recruitment Examination Admit Card
              </h1>
            </div>
          </div>

          {onNavigateToApply && (
            <button
              type="button"
              onClick={onNavigateToApply}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-indigo-50 hover:bg-indigo-100 text-indigo-900 font-bold rounded-xl text-xs transition cursor-pointer"
            >
              <FileText className="w-4 h-4" />
              <span>Apply for a Job</span>
            </button>
          )}
        </div>

        {/* Lookup Search Form Box */}
        <div className="bg-white rounded-2xl p-6 sm:p-7 shadow-xs border border-slate-200 space-y-5">
          <div className="space-y-1">
            <h2 className="text-base font-extrabold text-slate-900">
              Download Your Examination Admit Card
            </h2>
            <p className="text-xs text-slate-500">
              Enter your Applicant Tracking ID (e.g. <span className="font-mono font-bold text-slate-700">JOB-2026-0001</span>) and registered mobile number to retrieve and download your official admit card.
            </p>
          </div>

          {errorMessage && (
            <div className="bg-red-50 border border-red-300 text-red-800 p-3.5 rounded-xl font-bold flex items-center gap-2.5 text-xs">
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
              <span>{errorMessage}</span>
            </div>
          )}

          <form onSubmit={handleLookup} className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Applicant Tracking ID *
              </label>
              <input
                type="text"
                required
                placeholder="e.g. JOB-2026-0001"
                value={trackingId}
                onChange={e => setTrackingId(e.target.value.toUpperCase())}
                className="w-full border border-slate-300 rounded-xl p-2.5 text-xs font-mono font-bold text-slate-900 uppercase focus:ring-2 focus:ring-indigo-500 outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Registered Mobile Number / DOB *
              </label>
              <input
                type="text"
                required
                placeholder="e.g. 01712345678 or YYYY-MM-DD"
                value={phoneOrDob}
                onChange={e => setPhoneOrDob(e.target.value)}
                className="w-full border border-slate-300 rounded-xl p-2.5 text-xs font-medium text-slate-900 focus:ring-2 focus:ring-indigo-500 outline-none font-mono"
              />
            </div>

            <div className="flex items-end">
              <button
                type="submit"
                disabled={isSearching}
                className="w-full py-2.5 px-4 bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold rounded-xl text-xs transition flex items-center justify-center gap-2 shadow-xs cursor-pointer disabled:opacity-50"
              >
                {isSearching ? (
                  <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                ) : (
                  <>
                    <Search className="w-4 h-4" />
                    <span>Search Admit Card</span>
                  </>
                )}
              </button>
            </div>
          </form>
        </div>

        {/* =================================================================== */}
        {/* RESULT CASE 1: UNPUBLISHED / PENDING / REJECTED STATUS NOTICES     */}
        {/* =================================================================== */}
        {resultState.status === 'unpublished' && (
          <div className="bg-amber-50 border border-amber-200 rounded-2xl p-6 shadow-xs space-y-3">
            <div className="flex items-center gap-2.5 text-amber-900">
              <Info className="w-6 h-6 text-amber-600 shrink-0" />
              <h3 className="font-extrabold text-sm sm:text-base">
                Admit Card Under Preparation / Review
              </h3>
            </div>
            <p className="text-xs text-amber-800 leading-relaxed">
              {resultState.message || 'Your application has been received and approved, but the official Admit Card for this examination has not been published yet. The recruitment committee is currently finalizing hall seating arrangements. Please monitor website notices or check back later.'}
            </p>
            {resultState.application && (
              <div className="bg-white/80 p-3 rounded-xl border border-amber-200 text-xs space-y-1 text-slate-700">
                <div>Candidate: <strong className="text-slate-900">{resultState.application.fullNameEn}</strong></div>
                <div>Post Applied: <strong className="text-indigo-900">{resultState.application.postAppliedFor}</strong></div>
                <div>Tracking ID: <span className="font-mono font-bold text-slate-900">{resultState.application.trackingId}</span></div>
              </div>
            )}
          </div>
        )}

        {resultState.status === 'pending' && (
          <div className="bg-blue-50 border border-blue-200 rounded-2xl p-6 shadow-xs space-y-3">
            <div className="flex items-center gap-2.5 text-blue-900">
              <Clock className="w-6 h-6 text-blue-600 shrink-0" />
              <h3 className="font-extrabold text-sm sm:text-base">
                Application Under Scrutiny
              </h3>
            </div>
            <p className="text-xs text-blue-800 leading-relaxed">
              {resultState.message || 'Your application is currently under review by the recruitment committee. Examination schedules will be published upon completion of scrutiny.'}
            </p>
          </div>
        )}

        {resultState.status === 'rejected' && (
          <div className="bg-rose-50 border border-rose-200 rounded-2xl p-6 shadow-xs space-y-3">
            <div className="flex items-center gap-2.5 text-rose-900">
              <AlertCircle className="w-6 h-6 text-rose-600 shrink-0" />
              <h3 className="font-extrabold text-sm sm:text-base">
                Application Not Shortlisted
              </h3>
            </div>
            <p className="text-xs text-rose-800 leading-relaxed">
              {resultState.message || 'We regret to inform you that you have not been shortlisted for this recruitment examination.'}
            </p>
          </div>
        )}

        {/* =================================================================== */}
        {/* RESULT CASE 2: PUBLISHED ADMIT CARD (OFFICIAL RENDERING & PRINT)   */}
        {/* =================================================================== */}
        {resultState.status === 'published' && resultState.admitCard && resultState.application && (
          <div className="space-y-4">
            {/* Top Action Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 bg-emerald-50 border border-emerald-200 p-4 rounded-2xl text-emerald-900">
              <div className="flex items-center gap-2 font-bold text-xs">
                <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                <span>Admit Card is Officially Published and Ready for Print!</span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handlePrintAdmitCard}
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold rounded-xl text-xs flex items-center gap-1.5 shadow-xs transition cursor-pointer"
                >
                  <Printer className="w-4 h-4" />
                  <span>Print Admit Card</span>
                </button>
              </div>
            </div>

            {/* Admit Card Visual Layout */}
            <div className="bg-white rounded-2xl border-2 border-indigo-950 p-6 sm:p-8 shadow-md relative space-y-6">
              {/* Header */}
              <div className="text-center border-b-2 border-indigo-950 pb-4 space-y-1">
                <h3 className="text-lg sm:text-2xl font-black uppercase tracking-wide text-indigo-950">
                  {db.schoolSettings.nameEn || 'Institution Recruitment Authority'}
                </h3>
                <p className="text-xs text-slate-500">
                  {db.schoolSettings.address || ''} | EIIN: {db.schoolSettings.eiin || 'N/A'}
                </p>
                <div className="inline-block bg-indigo-950 text-white text-xs font-black px-4 py-1 rounded-md uppercase tracking-wider mt-2">
                  RECRUITMENT EXAMINATION ADMIT CARD
                </div>
              </div>

              {/* Roll and Tracking Number Strip */}
              <div className="bg-slate-50 border border-indigo-950/20 rounded-xl p-3 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <span className="text-[10px] font-extrabold text-slate-500 uppercase tracking-wider block">
                    Exam Roll Number
                  </span>
                  <span className="text-lg font-black font-mono text-indigo-950">
                    {resultState.admitCard.examRollNo}
                  </span>
                </div>
                <div className="text-right">
                  <span className="text-[10px] font-extrabold text-slate-500 uppercase tracking-wider block">
                    Applicant Tracking ID
                  </span>
                  <span className="text-sm font-black font-mono text-slate-800">
                    {resultState.application.trackingId}
                  </span>
                </div>
              </div>

              {/* Candidate Info + Photo */}
              <div className="flex flex-col sm:flex-row items-center sm:items-start justify-between gap-6">
                <div className="space-y-2 text-xs flex-1 text-slate-800">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div>
                      <span className="text-slate-500 block text-[11px]">Post Applied For:</span>
                      <strong className="text-indigo-900 text-sm font-black">{resultState.application.postAppliedFor}</strong>
                    </div>
                    <div>
                      <span className="text-slate-500 block text-[11px]">Candidate Full Name:</span>
                      <strong className="text-slate-900 text-sm">{resultState.application.fullNameEn}</strong>
                    </div>
                    <div>
                      <span className="text-slate-500 block text-[11px]">Father's Name:</span>
                      <span className="font-semibold">{resultState.application.fatherName}</span>
                    </div>
                    <div>
                      <span className="text-slate-500 block text-[11px]">Mother's Name:</span>
                      <span className="font-semibold">{resultState.application.motherName}</span>
                    </div>
                    <div>
                      <span className="text-slate-500 block text-[11px]">Date of Birth:</span>
                      <span className="font-semibold">{resultState.application.dateOfBirth}</span>
                    </div>
                    <div>
                      <span className="text-slate-500 block text-[11px]">NID / Birth Reg No:</span>
                      <span className="font-mono font-bold text-slate-900">{resultState.application.nidOrBirthReg}</span>
                    </div>
                  </div>
                </div>

                <div className="w-24 h-28 rounded-xl border-2 border-indigo-950 overflow-hidden bg-slate-100 flex items-center justify-center shrink-0 shadow-inner">
                  {resultState.application.photoUrl ? (
                    <img src={resultState.application.photoUrl} alt="Photo" className="w-full h-full object-cover" />
                  ) : (
                    <User className="w-10 h-10 text-slate-400" />
                  )}
                </div>
              </div>

              {/* Exam Schedule & Venue Box */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-indigo-50/70 border border-indigo-200 rounded-xl p-4 text-xs">
                <div>
                  <span className="text-indigo-900/70 font-extrabold uppercase text-[10px] block">
                    Examination Date
                  </span>
                  <span className="text-sm font-black text-indigo-950 flex items-center gap-1.5 mt-0.5">
                    <Calendar className="w-4 h-4 text-indigo-700" />
                    <span>{resultState.admitCard.examDate}</span>
                  </span>
                </div>

                <div>
                  <span className="text-indigo-900/70 font-extrabold uppercase text-[10px] block">
                    Exam Time
                  </span>
                  <span className="text-sm font-black text-indigo-950 flex items-center gap-1.5 mt-0.5">
                    <Clock className="w-4 h-4 text-indigo-700" />
                    <span>{resultState.admitCard.examTime}</span>
                  </span>
                </div>

                <div>
                  <span className="text-indigo-900/70 font-extrabold uppercase text-[10px] block">
                    Exam Center / Room
                  </span>
                  <span className="text-sm font-black text-indigo-950 flex items-center gap-1.5 mt-0.5">
                    <MapPin className="w-4 h-4 text-indigo-700" />
                    <span>{resultState.admitCard.examCenter}</span>
                  </span>
                </div>
              </div>

              {/* Instructions */}
              <div className="border-t border-slate-200 pt-3 text-[11px] text-slate-600 space-y-1.5">
                <h4 className="font-extrabold text-slate-900 uppercase text-xs">Important Guidelines:</h4>
                <ol className="list-decimal pl-4 space-y-1">
                  {(resultState.admitCard.instructions || '')
                    .split('\n')
                    .filter((s: string) => s.trim().length > 0)
                    .map((inst: string, i: number) => (
                      <li key={i}>{inst}</li>
                    ))}
                </ol>
              </div>

              {/* Signatures & Seal */}
              <div className="flex items-end justify-between pt-6 border-t border-slate-200 text-center text-xs">
                <div className="w-32 space-y-1">
                  {resultState.application.signatureUrl ? (
                    <img src={resultState.application.signatureUrl} alt="Signature" className="h-8 max-w-full object-contain mx-auto" />
                  ) : null}
                  <div className="border-t border-slate-800 pt-1 font-bold text-[11px]">
                    Candidate's Signature
                  </div>
                </div>

                <div className="space-y-1">
                  {qrCodeDataUrl && (
                    <img src={qrCodeDataUrl} alt="QR" className="w-14 h-14 mx-auto" />
                  )}
                  <span className="text-[9px] text-slate-400 block">QR Security Token</span>
                </div>

                <div className="w-36 space-y-1">
                  <div className="h-8 flex items-center justify-center text-slate-400 font-serif italic text-xs">
                    Official Authority Seal
                  </div>
                  <div className="border-t border-slate-800 pt-1 font-bold text-[11px]">
                    Convener / Principal<br />Recruitment Board
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
