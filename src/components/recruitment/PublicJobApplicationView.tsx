import React, { useState } from 'react';
import {
  Briefcase,
  User,
  GraduationCap,
  Calendar,
  Phone,
  Mail,
  MapPin,
  Upload,
  Camera,
  CheckCircle2,
  AlertCircle,
  FileText,
  Printer,
  Download,
  Plus,
  Trash2,
  Copy,
  ExternalLink,
  ShieldCheck,
  Check,
  Search,
  ArrowRight,
  ArrowLeft,
  X
} from 'lucide-react';
import QRCode from 'qrcode';
import { AppDatabase } from '../../services/storage';
import { EducationalQualification, JobApplication } from '../../types/recruitment';

interface PublicJobApplicationViewProps {
  db: AppDatabase;
  onUpdateDb: (updated: AppDatabase) => void;
  onNavigateToAdmitCard?: () => void;
  onBackToWebsite?: () => void;
}

const POPULAR_JOB_POSTS = [
  'Assistant Teacher (English)',
  'Assistant Teacher (Mathematics)',
  'Assistant Teacher (Science)',
  'Assistant Teacher (Bangla)',
  'Assistant Teacher (ICT & Computer)',
  'Assistant Teacher (Social Science)',
  'Assistant Teacher (Religion / Islam)',
  'Senior Teacher (Secondary Section)',
  'Senior Teacher (College Section)',
  'Headmaster / Principal',
  'Assistant Headmaster / Vice Principal',
  'Senior Accountant / Bursar',
  'Office Assistant-cum-Computer Typist',
  'Librarian / Assistant Librarian',
  'Science / Computer Lab Assistant',
  'Security Guard / Office Peon',
  'Other (Specify Below)'
];

const DEFAULT_QUALIFICATIONS: EducationalQualification[] = [
  {
    id: 'qual-1',
    examLevel: 'SSC / Dakhil / O-Level',
    boardOrUniversity: 'Dhaka',
    passingYear: '2016',
    subjectOrGroup: 'Science',
    resultOrGpa: 'GPA 5.00 / 5.00'
  },
  {
    id: 'qual-2',
    examLevel: 'HSC / Alim / A-Level',
    boardOrUniversity: 'Dhaka',
    passingYear: '2018',
    subjectOrGroup: 'Science',
    resultOrGpa: 'GPA 5.00 / 5.00'
  },
  {
    id: 'qual-3',
    examLevel: 'Degree / Honors (B.Sc / B.A / B.Com)',
    boardOrUniversity: 'University of Dhaka',
    passingYear: '2022',
    subjectOrGroup: 'Mathematics',
    resultOrGpa: 'First Class / CGPA 3.65'
  }
];

export const PublicJobApplicationView: React.FC<PublicJobApplicationViewProps> = ({
  db,
  onUpdateDb,
  onNavigateToAdmitCard,
  onBackToWebsite
}) => {
  // Form State
  const [selectedPost, setSelectedPost] = useState<string>('Assistant Teacher (English)');
  const [customPost, setCustomPost] = useState<string>('');
  const [fullNameEn, setFullNameEn] = useState<string>('');
  const [fullNameBn, setFullNameBn] = useState<string>('');
  const [fatherName, setFatherName] = useState<string>('');
  const [motherName, setMotherName] = useState<string>('');
  const [dateOfBirth, setDateOfBirth] = useState<string>('1998-05-15');
  const [gender, setGender] = useState<'Male' | 'Female' | 'Other'>('Male');
  const [bloodGroup, setBloodGroup] = useState<string>('B+');
  const [religion, setReligion] = useState<string>('Islam');
  const [maritalStatus, setMaritalStatus] = useState<string>('Unmarried');
  const [nidOrBirthReg, setNidOrBirthReg] = useState<string>('');
  const [phone, setPhone] = useState<string>('');
  const [email, setEmail] = useState<string>('');
  const [presentAddress, setPresentAddress] = useState<string>('');
  const [permanentAddress, setPermanentAddress] = useState<string>('');
  const [sameAsPresent, setSameAsPresent] = useState<boolean>(false);
  const [qualifications, setQualifications] = useState<EducationalQualification[]>(DEFAULT_QUALIFICATIONS);
  const [experienceYears, setExperienceYears] = useState<string>('2 Years');
  const [experienceDetails, setExperienceDetails] = useState<string>('Worked as Junior Instructor at Model High School (2022-2024)');
  const [specialSkills, setSpecialSkills] = useState<string>('MS Office, ICT Teaching, Fluent English Communication, Multimedia Classroom');
  const [photoUrl, setPhotoUrl] = useState<string>('');
  const [signatureUrl, setSignatureUrl] = useState<string>('');
  const [declarationAccepted, setDeclarationAccepted] = useState<boolean>(false);

  // Status & Submission States
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [successApplication, setSuccessApplication] = useState<JobApplication | null>(null);
  const [qrCodeDataUrl, setQrCodeDataUrl] = useState<string>('');
  const [copiedTrackingId, setCopiedTrackingId] = useState<boolean>(false);

  // Handle Photo Upload
  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setErrorMessage('Please upload a valid image file (JPG or PNG).');
      return;
    }
    if (file.size > 3 * 1024 * 1024) {
      setErrorMessage('Photo image size should be less than 3 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setPhotoUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  // Handle Signature Upload
  const handleSignatureUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setErrorMessage('Please upload a valid image file for applicant signature.');
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setErrorMessage('Signature file size should be less than 2 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setSignatureUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  // Qualification Table Operations
  const handleAddQualification = () => {
    const newQual: EducationalQualification = {
      id: `qual-${Date.now()}`,
      examLevel: 'Other / Training / Certificate',
      boardOrUniversity: '',
      passingYear: new Date().getFullYear().toString(),
      subjectOrGroup: '',
      resultOrGpa: ''
    };
    setQualifications([...qualifications, newQual]);
  };

  const handleUpdateQualification = (id: string, field: keyof EducationalQualification, value: string) => {
    setQualifications(qualifications.map(q => q.id === id ? { ...q, [field]: value } : q));
  };

  const handleRemoveQualification = (id: string) => {
    if (qualifications.length <= 1) {
      setErrorMessage('At least one educational qualification is required.');
      return;
    }
    setQualifications(qualifications.filter(q => q.id !== id));
  };

  // Form Submission
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');

    const effectivePost = selectedPost === 'Other (Specify Below)' ? customPost.trim() : selectedPost;
    if (!effectivePost) {
      setErrorMessage('Please select or specify the post applied for.');
      return;
    }

    if (!fullNameEn.trim()) {
      setErrorMessage('Please enter your full name in English.');
      return;
    }

    if (!phone.trim()) {
      setErrorMessage('Please enter a valid mobile number for application tracking and SMS alerts.');
      return;
    }

    if (!nidOrBirthReg.trim()) {
      setErrorMessage('Please provide your National ID (NID) or Birth Registration Number.');
      return;
    }

    if (!photoUrl) {
      setErrorMessage('Please upload a passport-size photo for official identification and admit card generation.');
      return;
    }

    if (!signatureUrl) {
      setErrorMessage('Please upload your official signature.');
      return;
    }

    if (!declarationAccepted) {
      setErrorMessage('Please confirm that the information provided is correct and genuine by ticking the declaration box.');
      return;
    }

    setIsSubmitting(true);

    const payload = {
      postAppliedFor: effectivePost,
      fullNameEn: fullNameEn.trim(),
      fullNameBn: fullNameBn.trim() || undefined,
      fatherName: fatherName.trim(),
      motherName: motherName.trim(),
      dateOfBirth,
      gender,
      bloodGroup,
      religion,
      maritalStatus,
      nidOrBirthReg: nidOrBirthReg.trim(),
      phone: phone.trim(),
      email: email.trim(),
      presentAddress: presentAddress.trim(),
      permanentAddress: (sameAsPresent ? presentAddress : permanentAddress).trim(),
      qualifications,
      experienceYears: experienceYears.trim(),
      experienceDetails: experienceDetails.trim(),
      specialSkills: specialSkills.trim(),
      photoUrl,
      signatureUrl
    };

    try {
      const response = await fetch('/api/recruitment/apply', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      const resData = await response.json();
      if (resData.success && resData.application) {
        const app = resData.application as JobApplication;
        setSuccessApplication(app);

        // Update local state / db
        const existingApps = db.jobApplications || [];
        onUpdateDb({
          ...db,
          jobApplications: [app, ...existingApps.filter(a => a.id !== app.id)]
        });

        // Generate QR code for Application Tracking ID
        try {
          const qrUrl = await QRCode.toDataURL(JSON.stringify({
            trackingId: app.trackingId,
            name: app.fullNameEn,
            post: app.postAppliedFor,
            nid: app.nidOrBirthReg,
            school: db.schoolSettings.nameEn
          }), { width: 140, margin: 1 });
          setQrCodeDataUrl(qrUrl);
        } catch {}
      } else {
        setErrorMessage(resData.error || 'Failed to submit job application. Please verify all details.');
      }
    } catch (err: any) {
      setErrorMessage('Server network error while submitting application: ' + err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCopyTrackingId = () => {
    if (!successApplication) return;
    navigator.clipboard.writeText(successApplication.trackingId);
    setCopiedTrackingId(true);
    setTimeout(() => setCopiedTrackingId(false), 3000);
  };

  // Print Official Application CV
  const handlePrintApplication = () => {
    if (!successApplication) return;
    const printWindow = window.open('', '_blank');
    if (!printWindow) return;

    const qualRows = (successApplication.qualifications || []).map((q, i) => `
      <tr>
        <td style="text-align: center;">${i + 1}</td>
        <td><strong>${q.examLevel}</strong></td>
        <td>${q.boardOrUniversity}</td>
        <td style="text-align: center;">${q.passingYear}</td>
        <td>${q.subjectOrGroup}</td>
        <td style="text-align: center; font-weight: bold;">${q.resultOrGpa}</td>
      </tr>
    `).join('');

    printWindow.document.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>Job Application Form - ${successApplication.trackingId}</title>
          <style>
            body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; font-size: 11px; margin: 20px; color: #111; line-height: 1.4; }
            .header { text-align: center; border-bottom: 2px solid #1e1b4b; padding-bottom: 8px; margin-bottom: 12px; }
            .header h1 { margin: 0; font-size: 18px; text-transform: uppercase; color: #1e1b4b; }
            .header p { margin: 2px 0; color: #555; font-size: 10px; }
            .badge-title { display: inline-block; background: #1e1b4b; color: #fff; padding: 3px 12px; font-weight: bold; border-radius: 4px; font-size: 11px; margin-top: 5px; }
            .top-meta { display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 12px; border: 1px solid #cbd5e1; padding: 10px; border-radius: 6px; }
            .meta-left { flex: 1; }
            .photo-box { width: 90px; height: 110px; border: 1px solid #333; display: flex; align-items: center; justify-content: center; overflow: hidden; background: #f8fafc; }
            .photo-box img { width: 100%; height: 100%; object-fit: cover; }
            .section-title { font-size: 12px; font-weight: bold; background: #f1f5f9; border-left: 4px solid #312e81; padding: 4px 8px; margin: 10px 0 6px; text-transform: uppercase; }
            table { width: 100%; border-collapse: collapse; margin-bottom: 10px; }
            th, td { border: 1px solid #cbd5e1; padding: 5px 8px; font-size: 10.5px; }
            th { background: #f8fafc; text-align: left; font-weight: bold; }
            .table-two-col td { width: 50%; vertical-align: top; }
            .footer-sig { display: flex; justify-content: space-between; margin-top: 40px; padding: 0 30px; }
            .sig-block { text-align: center; width: 180px; }
            .sig-line { border-top: 1px solid #333; margin-top: 35px; font-weight: bold; padding-top: 4px; font-size: 10px; }
            @media print {
              body { margin: 10mm; }
              @page { size: portrait; margin: 10mm; }
            }
          </style>
        </head>
        <body>
          <div class="header">
            <h1>${db.schoolSettings.nameEn || 'Institutional Authority'}</h1>
            <p>${db.schoolSettings.address || ''} | Phone: ${db.schoolSettings.phone || ''} | EIIN: ${db.schoolSettings.eiin || 'N/A'}</p>
            <div class="badge-title">OFFICIAL RECRUITMENT APPLICATION & CURRICULUM VITAE</div>
          </div>

          <div class="top-meta">
            <div class="meta-left">
              <p style="margin: 0 0 4px; font-size: 14px;"><strong>Applicant Tracking ID:</strong> <span style="font-family: monospace; color: #1e1b4b; font-weight: 900;">${successApplication.trackingId}</span></p>
              <p style="margin: 0 0 4px;"><strong>Post Applied For:</strong> <span style="font-weight: bold; color: #312e81;">${successApplication.postAppliedFor}</span></p>
              <p style="margin: 0 0 4px;"><strong>Submission Date:</strong> ${new Date(successApplication.submittedAt).toLocaleDateString()} at ${new Date(successApplication.submittedAt).toLocaleTimeString()}</p>
              <p style="margin: 0;"><strong>Status:</strong> <span style="text-transform: uppercase; font-weight: bold; color: #0284c7;">${successApplication.status}</span></p>
            </div>
            <div class="photo-box">
              ${successApplication.photoUrl ? `<img src="${successApplication.photoUrl}" alt="Photo" />` : '<span>Photo</span>'}
            </div>
          </div>

          <div class="section-title">1. Personal Information</div>
          <table class="table-two-col">
            <tr>
              <td><strong>Full Name (English):</strong> ${successApplication.fullNameEn}</td>
              <td><strong>Full Name (Bangla):</strong> ${successApplication.fullNameBn || 'N/A'}</td>
            </tr>
            <tr>
              <td><strong>Father's Name:</strong> ${successApplication.fatherName}</td>
              <td><strong>Mother's Name:</strong> ${successApplication.motherName}</td>
            </tr>
            <tr>
              <td><strong>Date of Birth:</strong> ${successApplication.dateOfBirth}</td>
              <td><strong>Gender:</strong> ${successApplication.gender} | <strong>Blood Group:</strong> ${successApplication.bloodGroup || 'N/A'}</td>
            </tr>
            <tr>
              <td><strong>Religion:</strong> ${successApplication.religion || 'N/A'}</td>
              <td><strong>Marital Status:</strong> ${successApplication.maritalStatus || 'N/A'}</td>
            </tr>
            <tr>
              <td><strong>NID / Birth Registration No:</strong> <span style="font-family: monospace; font-weight: bold;">${successApplication.nidOrBirthReg}</span></td>
              <td><strong>Contact Mobile:</strong> <span style="font-family: monospace; font-weight: bold;">${successApplication.phone}</span></td>
            </tr>
            <tr>
              <td colspan="2"><strong>Official Email:</strong> ${successApplication.email || 'N/A'}</td>
            </tr>
            <tr>
              <td><strong>Present Address:</strong><br />${successApplication.presentAddress}</td>
              <td><strong>Permanent Address:</strong><br />${successApplication.permanentAddress}</td>
            </tr>
          </table>

          <div class="section-title">2. Academic & Educational Qualifications</div>
          <table>
            <thead>
              <tr>
                <th style="width: 30px; text-align: center;">SL</th>
                <th>Examination Level</th>
                <th>Board / University</th>
                <th style="width: 70px; text-align: center;">Passing Year</th>
                <th>Subject / Group</th>
                <th style="width: 100px; text-align: center;">Result / GPA</th>
              </tr>
            </thead>
            <tbody>
              ${qualRows}
            </tbody>
          </table>

          <div class="section-title">3. Professional Experience & Special Competencies</div>
          <table class="table-two-col">
            <tr>
              <td><strong>Total Experience:</strong> ${successApplication.experienceYears || 'None'}</td>
              <td><strong>Key Technical Skills:</strong> ${successApplication.specialSkills || 'N/A'}</td>
            </tr>
            <tr>
              <td colspan="2"><strong>Previous Institutional Details:</strong><br />${successApplication.experienceDetails || 'None'}</td>
            </tr>
          </table>

          <div class="section-title">4. Applicant Declaration & Verification</div>
          <p style="font-size: 10px; color: #475569; margin: 4px 0 10px;">
            I hereby declare that all information provided in this recruitment application is authentic, accurate, and complete to the best of my knowledge. I understand that any discrepancy or false declaration will lead to immediate disqualification and cancellation of candidacies.
          </p>

          <div class="footer-sig">
            <div class="sig-block">
              ${qrCodeDataUrl ? `<img src="${qrCodeDataUrl}" style="width: 70px; height: 70px;" />` : ''}
              <div style="font-size: 8px; color: #64748b;">Verification QR Code</div>
            </div>
            <div class="sig-block">
              ${successApplication.signatureUrl ? `<img src="${successApplication.signatureUrl}" style="max-height: 40px; max-width: 130px; object-fit: contain;" />` : ''}
              <div class="sig-line">Applicant's Signature</div>
              <div style="font-size: 8px; color: #64748b;">Date: ${new Date(successApplication.submittedAt).toLocaleDateString()}</div>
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
        {/* Navigation & Header Breadcrumbs */}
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
                <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-indigo-50 text-indigo-700 uppercase tracking-wider">
                  Public Career Portal
                </span>
                <span className="text-slate-300">•</span>
                <span className="text-xs text-slate-500 font-medium">Session 2026</span>
              </div>
              <h1 className="text-lg sm:text-xl font-black text-slate-900 tracking-tight mt-0.5">
                Online Job Recruitment & Application Portal
              </h1>
            </div>
          </div>

          {onNavigateToAdmitCard && (
            <button
              type="button"
              onClick={onNavigateToAdmitCard}
              className="inline-flex items-center gap-2 px-4 py-2 bg-slate-900 hover:bg-slate-800 text-amber-400 font-bold rounded-xl text-xs transition cursor-pointer shadow-xs"
            >
              <Download className="w-4 h-4" />
              <span>Download Admit Card</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Institution Info Card */}
        <div className="bg-gradient-to-r from-indigo-950 via-indigo-900 to-slate-900 text-white rounded-2xl p-6 sm:p-7 shadow-lg relative overflow-hidden">
          <div className="relative z-10 flex flex-col sm:flex-row items-center sm:items-start gap-5 text-center sm:text-left">
            {db.schoolSettings.logoUrl ? (
              <img
                src={db.schoolSettings.logoUrl}
                alt="Logo"
                className="w-16 h-16 rounded-2xl bg-white p-1 object-contain shadow-md shrink-0"
              />
            ) : (
              <div className="w-16 h-16 rounded-2xl bg-amber-400 text-indigo-950 font-black text-2xl flex items-center justify-center shrink-0">
                {db.schoolSettings.nameEn ? db.schoolSettings.nameEn.charAt(0) : 'I'}
              </div>
            )}
            <div className="space-y-1">
              <h2 className="text-lg sm:text-2xl font-black uppercase tracking-wide">
                {db.schoolSettings.nameEn || 'Institution Recruitment Board'}
              </h2>
              <p className="text-slate-300 text-xs sm:text-sm">
                {db.schoolSettings.address || ''} | EIIN: {db.schoolSettings.eiin || 'N/A'}
              </p>
              <div className="pt-2 flex flex-wrap items-center justify-center sm:justify-start gap-2">
                <span className="px-2.5 py-1 bg-white/10 backdrop-blur-md rounded-lg text-xs font-semibold text-amber-300">
                  Direct Recruitment Application
                </span>
                <span className="px-2.5 py-1 bg-emerald-500/20 text-emerald-300 rounded-lg text-xs font-semibold">
                  Transparent E-Admit Card System
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Error Notification */}
        {errorMessage && (
          <div className="bg-red-50 border border-red-300 text-red-800 p-4 rounded-2xl font-bold flex items-start gap-3 shadow-sm">
            <AlertCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
            <div className="text-xs space-y-1">
              <p className="font-extrabold text-sm text-red-900">Please Check Your Submission</p>
              <p>{errorMessage}</p>
            </div>
          </div>
        )}

        {/* Application Form */}
        <form onSubmit={handleSubmit} className="space-y-6">
          {/* SECTION 1: POST SELECTION */}
          <div className="bg-white rounded-2xl p-6 shadow-xs border border-slate-200 space-y-4">
            <div className="flex items-center gap-2.5 pb-3 border-b border-slate-100">
              <div className="w-8 h-8 rounded-xl bg-indigo-50 text-indigo-700 flex items-center justify-center font-bold">
                1
              </div>
              <div>
                <h3 className="font-extrabold text-slate-900 text-sm">Post Selection</h3>
                <p className="text-[11px] text-slate-500">Select the designation you are applying for</p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Post Applied For *
                </label>
                <select
                  value={selectedPost}
                  onChange={e => setSelectedPost(e.target.value)}
                  className="w-full border border-slate-300 rounded-xl p-2.5 text-xs font-bold text-slate-800 focus:ring-2 focus:ring-indigo-500 outline-none bg-white"
                >
                  {POPULAR_JOB_POSTS.map(p => (
                    <option key={p} value={p}>{p}</option>
                  ))}
                </select>
              </div>

              {selectedPost === 'Other (Specify Below)' && (
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Specify Custom Post Name *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Physical Education Teacher"
                    value={customPost}
                    onChange={e => setCustomPost(e.target.value)}
                    className="w-full border border-slate-300 rounded-xl p-2.5 text-xs font-bold text-slate-800 focus:ring-2 focus:ring-indigo-500 outline-none"
                  />
                </div>
              )}
            </div>
          </div>

          {/* SECTION 2: APPLICANT PERSONAL INFORMATION */}
          <div className="bg-white rounded-2xl p-6 shadow-xs border border-slate-200 space-y-4">
            <div className="flex items-center gap-2.5 pb-3 border-b border-slate-100">
              <div className="w-8 h-8 rounded-xl bg-indigo-50 text-indigo-700 flex items-center justify-center font-bold">
                2
              </div>
              <div>
                <h3 className="font-extrabold text-slate-900 text-sm">Personal Information</h3>
                <p className="text-[11px] text-slate-500">Applicant identity, parentage, and contact details</p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Full Name (English - BLOCK LETTERS) *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. MOHAMMAD ASHRAFUL ISLAM"
                  value={fullNameEn}
                  onChange={e => setFullNameEn(e.target.value.toUpperCase())}
                  className="w-full border border-slate-300 rounded-xl p-2.5 text-xs font-bold text-slate-900 focus:ring-2 focus:ring-indigo-500 outline-none uppercase"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Full Name (Bangla - বাংলায় পূর্ণ নাম)
                </label>
                <input
                  type="text"
                  placeholder="উদাঃ মোঃ আশরাফুল ইসলাম"
                  value={fullNameBn}
                  onChange={e => setFullNameBn(e.target.value)}
                  className="w-full border border-slate-300 rounded-xl p-2.5 text-xs font-medium text-slate-800 focus:ring-2 focus:ring-indigo-500 outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Father's Name *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Md. Nurul Huda"
                  value={fatherName}
                  onChange={e => setFatherName(e.target.value)}
                  className="w-full border border-slate-300 rounded-xl p-2.5 text-xs font-medium text-slate-800 focus:ring-2 focus:ring-indigo-500 outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Mother's Name *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Begum Rokeya"
                  value={motherName}
                  onChange={e => setMotherName(e.target.value)}
                  className="w-full border border-slate-300 rounded-xl p-2.5 text-xs font-medium text-slate-800 focus:ring-2 focus:ring-indigo-500 outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Date of Birth *
                </label>
                <input
                  type="date"
                  required
                  value={dateOfBirth}
                  onChange={e => setDateOfBirth(e.target.value)}
                  className="w-full border border-slate-300 rounded-xl p-2.5 text-xs font-bold text-slate-800 focus:ring-2 focus:ring-indigo-500 outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Gender *
                  </label>
                  <select
                    value={gender}
                    onChange={e => setGender(e.target.value as any)}
                    className="w-full border border-slate-300 rounded-xl p-2.5 text-xs font-bold text-slate-800 focus:ring-2 focus:ring-indigo-500 outline-none bg-white"
                  >
                    <option value="Male">Male</option>
                    <option value="Female">Female</option>
                    <option value="Other">Other</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Blood Group
                  </label>
                  <select
                    value={bloodGroup}
                    onChange={e => setBloodGroup(e.target.value)}
                    className="w-full border border-slate-300 rounded-xl p-2.5 text-xs font-bold text-slate-800 focus:ring-2 focus:ring-indigo-500 outline-none bg-white"
                  >
                    <option value="A+">A+</option>
                    <option value="A-">A-</option>
                    <option value="B+">B+</option>
                    <option value="B-">B-</option>
                    <option value="O+">O+</option>
                    <option value="O-">O-</option>
                    <option value="AB+">AB+</option>
                    <option value="AB-">AB-</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  National ID (NID) / Birth Reg No *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. 19982692518000123"
                  value={nidOrBirthReg}
                  onChange={e => setNidOrBirthReg(e.target.value)}
                  className="w-full border border-slate-300 rounded-xl p-2.5 text-xs font-mono font-bold text-slate-900 focus:ring-2 focus:ring-indigo-500 outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Religion
                  </label>
                  <select
                    value={religion}
                    onChange={e => setReligion(e.target.value)}
                    className="w-full border border-slate-300 rounded-xl p-2.5 text-xs font-bold text-slate-800 focus:ring-2 focus:ring-indigo-500 outline-none bg-white"
                  >
                    <option value="Islam">Islam</option>
                    <option value="Hinduism">Hinduism</option>
                    <option value="Christianity">Christianity</option>
                    <option value="Buddhism">Buddhism</option>
                    <option value="Other">Other</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Marital Status
                  </label>
                  <select
                    value={maritalStatus}
                    onChange={e => setMaritalStatus(e.target.value)}
                    className="w-full border border-slate-300 rounded-xl p-2.5 text-xs font-bold text-slate-800 focus:ring-2 focus:ring-indigo-500 outline-none bg-white"
                  >
                    <option value="Unmarried">Unmarried</option>
                    <option value="Married">Married</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Contact Mobile Number *
                </label>
                <input
                  type="tel"
                  required
                  placeholder="e.g. 01712345678"
                  value={phone}
                  onChange={e => setPhone(e.target.value)}
                  className="w-full border border-slate-300 rounded-xl p-2.5 text-xs font-mono font-bold text-slate-900 focus:ring-2 focus:ring-indigo-500 outline-none"
                />
                <span className="text-[10px] text-slate-500 mt-0.5 block">
                  Used for Admit Card download and SMS notifications.
                </span>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Email Address *
                </label>
                <input
                  type="email"
                  required
                  placeholder="e.g. applicant@gmail.com"
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                  className="w-full border border-slate-300 rounded-xl p-2.5 text-xs font-medium text-slate-800 focus:ring-2 focus:ring-indigo-500 outline-none font-mono"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Present Address *
                </label>
                <textarea
                  required
                  rows={2}
                  placeholder="House / Road, Village / Area, Post Office, Upazila, District"
                  value={presentAddress}
                  onChange={e => setPresentAddress(e.target.value)}
                  className="w-full border border-slate-300 rounded-xl p-2.5 text-xs font-medium text-slate-800 focus:ring-2 focus:ring-indigo-500 outline-none"
                />
              </div>

              <div className="sm:col-span-2">
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-bold text-slate-700">
                    Permanent Address *
                  </label>
                  <label className="inline-flex items-center gap-1.5 text-[11px] font-bold text-indigo-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={sameAsPresent}
                      onChange={e => {
                        setSameAsPresent(e.target.checked);
                        if (e.target.checked) {
                          setPermanentAddress(presentAddress);
                        }
                      }}
                      className="rounded text-indigo-600 focus:ring-indigo-500"
                    />
                    <span>Same as Present Address</span>
                  </label>
                </div>
                <textarea
                  required
                  rows={2}
                  disabled={sameAsPresent}
                  placeholder="House / Road, Village / Area, Post Office, Upazila, District"
                  value={sameAsPresent ? presentAddress : permanentAddress}
                  onChange={e => setPermanentAddress(e.target.value)}
                  className="w-full border border-slate-300 rounded-xl p-2.5 text-xs font-medium text-slate-800 focus:ring-2 focus:ring-indigo-500 outline-none disabled:bg-slate-100"
                />
              </div>
            </div>
          </div>

          {/* SECTION 3: EDUCATIONAL QUALIFICATIONS */}
          <div className="bg-white rounded-2xl p-6 shadow-xs border border-slate-200 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-indigo-50 text-indigo-700 flex items-center justify-center font-bold">
                  3
                </div>
                <div>
                  <h3 className="font-extrabold text-slate-900 text-sm">Educational Qualifications</h3>
                  <p className="text-[11px] text-slate-500">Provide all academic degrees in chronological order</p>
                </div>
              </div>

              <button
                type="button"
                onClick={handleAddQualification}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-800 text-xs font-bold rounded-xl transition cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Row</span>
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 text-slate-700 font-extrabold text-[11px] border-b border-slate-200">
                    <th className="py-2.5 px-2">Exam Level</th>
                    <th className="py-2.5 px-2">Board / University</th>
                    <th className="py-2.5 px-2 w-24">Year</th>
                    <th className="py-2.5 px-2">Subject / Group</th>
                    <th className="py-2.5 px-2 w-32">Result / GPA</th>
                    <th className="py-2.5 px-2 w-10 text-center">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {qualifications.map((q) => (
                    <tr key={q.id}>
                      <td className="py-2 px-1">
                        <input
                          type="text"
                          required
                          value={q.examLevel}
                          onChange={e => handleUpdateQualification(q.id, 'examLevel', e.target.value)}
                          placeholder="e.g. SSC / Honors"
                          className="w-full border border-slate-200 rounded-lg p-1.5 text-xs font-bold text-slate-800"
                        />
                      </td>
                      <td className="py-2 px-1">
                        <input
                          type="text"
                          required
                          value={q.boardOrUniversity}
                          onChange={e => handleUpdateQualification(q.id, 'boardOrUniversity', e.target.value)}
                          placeholder="Board or University"
                          className="w-full border border-slate-200 rounded-lg p-1.5 text-xs font-medium text-slate-800"
                        />
                      </td>
                      <td className="py-2 px-1">
                        <input
                          type="text"
                          required
                          value={q.passingYear}
                          onChange={e => handleUpdateQualification(q.id, 'passingYear', e.target.value)}
                          placeholder="Year"
                          className="w-full border border-slate-200 rounded-lg p-1.5 text-xs font-medium text-slate-800 font-mono text-center"
                        />
                      </td>
                      <td className="py-2 px-1">
                        <input
                          type="text"
                          required
                          value={q.subjectOrGroup}
                          onChange={e => handleUpdateQualification(q.id, 'subjectOrGroup', e.target.value)}
                          placeholder="e.g. Science / Math"
                          className="w-full border border-slate-200 rounded-lg p-1.5 text-xs font-medium text-slate-800"
                        />
                      </td>
                      <td className="py-2 px-1">
                        <input
                          type="text"
                          required
                          value={q.resultOrGpa}
                          onChange={e => handleUpdateQualification(q.id, 'resultOrGpa', e.target.value)}
                          placeholder="e.g. GPA 5.00"
                          className="w-full border border-slate-200 rounded-lg p-1.5 text-xs font-bold text-slate-900"
                        />
                      </td>
                      <td className="py-2 px-1 text-center">
                        <button
                          type="button"
                          onClick={() => handleRemoveQualification(q.id)}
                          className="text-red-400 hover:text-red-700 p-1.5 rounded-lg hover:bg-red-50 cursor-pointer transition"
                          title="Remove row"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* SECTION 4: EXPERIENCE & SPECIAL SKILLS */}
          <div className="bg-white rounded-2xl p-6 shadow-xs border border-slate-200 space-y-4">
            <div className="flex items-center gap-2.5 pb-3 border-b border-slate-100">
              <div className="w-8 h-8 rounded-xl bg-indigo-50 text-indigo-700 flex items-center justify-center font-bold">
                4
              </div>
              <div>
                <h3 className="font-extrabold text-slate-900 text-sm">Professional Experience & Skills</h3>
                <p className="text-[11px] text-slate-500">Highlight previous employment, teaching experience, and computer skills</p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Total Experience
                </label>
                <input
                  type="text"
                  placeholder="e.g. 2 Years 6 Months (or 'Fresher')"
                  value={experienceYears}
                  onChange={e => setExperienceYears(e.target.value)}
                  className="w-full border border-slate-300 rounded-xl p-2.5 text-xs font-medium text-slate-800 focus:ring-2 focus:ring-indigo-500 outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Computer & Technical Skills
                </label>
                <input
                  type="text"
                  placeholder="e.g. MS Word, Excel, PowerPoint, ICT, Multimedia"
                  value={specialSkills}
                  onChange={e => setSpecialSkills(e.target.value)}
                  className="w-full border border-slate-300 rounded-xl p-2.5 text-xs font-medium text-slate-800 focus:ring-2 focus:ring-indigo-500 outline-none"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Previous Institutional Experience Details (If any)
                </label>
                <textarea
                  rows={2}
                  placeholder="Institution name, role, responsibilities, and dates of service..."
                  value={experienceDetails}
                  onChange={e => setExperienceDetails(e.target.value)}
                  className="w-full border border-slate-300 rounded-xl p-2.5 text-xs font-medium text-slate-800 focus:ring-2 focus:ring-indigo-500 outline-none"
                />
              </div>
            </div>
          </div>

          {/* SECTION 5: DOCUMENT & SIGNATURE UPLOADS */}
          <div className="bg-white rounded-2xl p-6 shadow-xs border border-slate-200 space-y-4">
            <div className="flex items-center gap-2.5 pb-3 border-b border-slate-100">
              <div className="w-8 h-8 rounded-xl bg-indigo-50 text-indigo-700 flex items-center justify-center font-bold">
                5
              </div>
              <div>
                <h3 className="font-extrabold text-slate-900 text-sm">Photo & Signature Upload</h3>
                <p className="text-[11px] text-slate-500">Passport photo and clear applicant signature for official Admit Card</p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
              {/* Photo Upload Box */}
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-3 text-center sm:text-left">
                <label className="block text-xs font-bold text-slate-800">
                  Passport Size Photo (300 x 300 px) *
                </label>
                <div className="flex flex-col sm:flex-row items-center gap-4">
                  <div className="w-24 h-28 rounded-xl border-2 border-dashed border-slate-300 bg-white flex items-center justify-center overflow-hidden shrink-0 shadow-inner">
                    {photoUrl ? (
                      <img src={photoUrl} alt="Photo" className="w-full h-full object-cover" />
                    ) : (
                      <Camera className="w-8 h-8 text-slate-300" />
                    )}
                  </div>
                  <div className="space-y-1.5 flex-1">
                    <label className="inline-flex items-center gap-2 px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-xl text-xs cursor-pointer shadow-xs transition">
                      <Upload className="w-3.5 h-3.5" />
                      <span>{photoUrl ? 'Change Photo' : 'Upload Photo'}</span>
                      <input
                        type="file"
                        accept="image/png, image/jpeg, image/jpg"
                        onChange={handlePhotoUpload}
                        className="hidden"
                      />
                    </label>
                    <p className="text-[10px] text-slate-500">
                      Recent formal photograph with light background. Max 3 MB.
                    </p>
                  </div>
                </div>
              </div>

              {/* Signature Upload Box */}
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-3 text-center sm:text-left">
                <label className="block text-xs font-bold text-slate-800">
                  Applicant's Signature (300 x 80 px) *
                </label>
                <div className="flex flex-col sm:flex-row items-center gap-4">
                  <div className="w-32 h-16 rounded-xl border-2 border-dashed border-slate-300 bg-white flex items-center justify-center overflow-hidden shrink-0 shadow-inner p-1">
                    {signatureUrl ? (
                      <img src={signatureUrl} alt="Signature" className="max-h-full max-w-full object-contain" />
                    ) : (
                      <span className="text-[11px] font-bold text-slate-400">Signature</span>
                    )}
                  </div>
                  <div className="space-y-1.5 flex-1">
                    <label className="inline-flex items-center gap-2 px-3.5 py-2 bg-slate-800 hover:bg-slate-900 text-white font-bold rounded-xl text-xs cursor-pointer shadow-xs transition">
                      <Upload className="w-3.5 h-3.5" />
                      <span>{signatureUrl ? 'Change Signature' : 'Upload Signature'}</span>
                      <input
                        type="file"
                        accept="image/png, image/jpeg, image/jpg"
                        onChange={handleSignatureUpload}
                        className="hidden"
                      />
                    </label>
                    <p className="text-[10px] text-slate-500">
                      Clear signature on white paper. Max 2 MB.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* SECTION 6: DECLARATION & SUBMISSION */}
          <div className="bg-white rounded-2xl p-6 shadow-xs border border-slate-200 space-y-4">
            <label className="flex items-start gap-3 cursor-pointer">
              <input
                type="checkbox"
                required
                checked={declarationAccepted}
                onChange={e => setDeclarationAccepted(e.target.checked)}
                className="mt-0.5 rounded text-indigo-600 focus:ring-indigo-500 w-4 h-4"
              />
              <span className="text-xs text-slate-700 leading-relaxed font-medium">
                I declare that the information provided in this application form is true, correct, and complete. In the event of any false statement or forged document, my application shall be cancelled and appropriate legal action may be taken by the authority.
              </span>
            </label>

            <div className="pt-3 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-4">
              <span className="text-[11px] text-slate-500">
                Tracking ID will be generated upon submission.
              </span>

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full sm:w-auto px-8 py-3 bg-gradient-to-r from-indigo-700 via-indigo-600 to-indigo-800 hover:from-indigo-800 hover:to-indigo-900 text-white font-extrabold rounded-xl shadow-md text-sm transition flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              >
                {isSubmitting ? (
                  <>
                    <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    <span>Submitting Application...</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-4 h-4 text-emerald-300" />
                    <span>Submit Job Application</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </form>
      </div>

      {/* =================================================================== */}
      {/* MODAL: APPLICATION SUBMITTED SUCCESS & OFFICIAL CV / PDF PREVIEW    */}
      {/* =================================================================== */}
      {successApplication && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-2xl w-full p-6 sm:p-8 shadow-2xl border border-slate-200 space-y-6 my-auto max-h-[92vh] overflow-y-auto">
            {/* Success Header */}
            <div className="text-center space-y-2 border-b border-slate-100 pb-5">
              <div className="w-14 h-14 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mx-auto shadow-sm">
                <Check className="w-7 h-7" />
              </div>
              <h2 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
                Application Successfully Submitted!
              </h2>
              <p className="text-xs text-slate-600 max-w-md mx-auto">
                Your online job application has been registered with the recruitment committee. Please save your Applicant Tracking ID.
              </p>

              {/* Tracking ID Box */}
              <div className="p-3.5 bg-indigo-50 border border-indigo-200 rounded-2xl max-w-sm mx-auto flex items-center justify-between gap-3 mt-3">
                <div className="text-left">
                  <span className="text-[10px] font-extrabold text-indigo-700 uppercase tracking-wider block">
                    Applicant Tracking ID
                  </span>
                  <span className="text-base font-black font-mono text-indigo-950">
                    {successApplication.trackingId}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleCopyTrackingId}
                  className="px-3 py-1.5 bg-white hover:bg-indigo-100 text-indigo-900 font-bold rounded-lg text-xs shadow-2xs border border-indigo-200 flex items-center gap-1 cursor-pointer transition"
                >
                  {copiedTrackingId ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedTrackingId ? 'Copied' : 'Copy'}</span>
                </button>
              </div>
            </div>

            {/* Application Overview Summary */}
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 text-xs space-y-2 text-slate-700">
              <div className="flex justify-between">
                <span>Post Applied:</span>
                <strong className="text-slate-900">{successApplication.postAppliedFor}</strong>
              </div>
              <div className="flex justify-between">
                <span>Applicant Name:</span>
                <strong className="text-slate-900">{successApplication.fullNameEn}</strong>
              </div>
              <div className="flex justify-between">
                <span>Mobile Number:</span>
                <span className="font-mono text-slate-900 font-bold">{successApplication.phone}</span>
              </div>
              <div className="flex justify-between">
                <span>Application Date:</span>
                <span>{new Date(successApplication.submittedAt).toLocaleDateString()}</span>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="space-y-3 pt-2">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={handlePrintApplication}
                  className="w-full py-3 bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold rounded-xl shadow-xs text-xs flex items-center justify-center gap-2 cursor-pointer transition"
                >
                  <Printer className="w-4 h-4" />
                  <span>Print Official CV / Application</span>
                </button>

                {onNavigateToAdmitCard && (
                  <button
                    type="button"
                    onClick={() => {
                      setSuccessApplication(null);
                      onNavigateToAdmitCard();
                    }}
                    className="w-full py-3 bg-slate-900 hover:bg-slate-800 text-amber-400 font-extrabold rounded-xl shadow-xs text-xs flex items-center justify-center gap-2 cursor-pointer transition"
                  >
                    <Download className="w-4 h-4" />
                    <span>Go to Admit Card Portal</span>
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={() => setSuccessApplication(null)}
                className="w-full py-2.5 text-slate-500 hover:text-slate-800 text-xs font-bold transition cursor-pointer"
              >
                Close Window
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
