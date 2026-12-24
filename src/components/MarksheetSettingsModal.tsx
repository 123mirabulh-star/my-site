import React, { useState } from 'react';
import {
  X,
  Save,
  Eye,
  Sliders,
  RotateCcw,
  CheckCircle2,
  Building,
  Table,
  FileCheck,
  Printer
} from 'lucide-react';
import { MarksheetSettings, SchoolSettings } from '../types';
import { DEFAULT_MARKSHEET_SETTINGS } from '../data/initialData';

interface MarksheetSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentSettings: MarksheetSettings;
  schoolSettings: SchoolSettings;
  onSave: (settings: MarksheetSettings) => void;
}

type ExtendedMarksheetSettings = MarksheetSettings & {
  bwBoldPrint?: boolean;
  showStudentPhoto?: boolean;
  showFatherMotherName?: boolean;
  showGroupSectionRoll?: boolean;
  showStudentId?: boolean;
  showAdmissionId?: boolean;
  showShift?: boolean;
  showMergedGpaColumn?: boolean;
  showAdditionalSubjectFor9_10_College?: boolean;
  showGpAbove2?: boolean;
  showFooterTagline?: boolean;
  footerTaglineText?: string;
};

const EXTENDED_DEFAULTS: ExtendedMarksheetSettings = {
  ...DEFAULT_MARKSHEET_SETTINGS,
  headerTitle: DEFAULT_MARKSHEET_SETTINGS.headerTitle || 'ACADEMIC TRANSCRIPT & MARKSHEET',
  bwBoldPrint: true,
  showStudentPhoto: true,
  showFatherMotherName: true,
  showGroupSectionRoll: true,
  showStudentId: true,
  showAdmissionId: true,
  showShift: true,
  showMergedGpaColumn: true,
  showAdditionalSubjectFor9_10_College: true,
  showGpAbove2: true,
  showFooterTagline: true,
  footerTaglineText: 'Education Builds a Better Tomorrow'
};

export const MarksheetSettingsModal: React.FC<MarksheetSettingsModalProps> = ({
  isOpen,
  onClose,
  currentSettings,
  schoolSettings,
  onSave
}) => {
  const currentExt = (currentSettings || {}) as ExtendedMarksheetSettings;
  const [settings, setSettings] = useState<ExtendedMarksheetSettings>({
    ...EXTENDED_DEFAULTS,
    ...currentExt,
    showStudentId: currentExt.showStudentId ?? true,
    showAdmissionId: currentExt.showAdmissionId ?? true,
    showShift: currentExt.showShift ?? true,
    showStudentPhoto: currentExt.showStudentPhoto ?? true,
    showFatherMotherName: currentExt.showFatherMotherName ?? true,
    showGroupSectionRoll: currentExt.showGroupSectionRoll ?? true,
    showMergedGpaColumn: currentExt.showMergedGpaColumn ?? true,
    showAdditionalSubjectFor9_10_College: currentExt.showAdditionalSubjectFor9_10_College ?? true,
    showGpAbove2: currentExt.showGpAbove2 ?? true,
    showFooterTagline: currentExt.showFooterTagline ?? true,
    bwBoldPrint: currentExt.bwBoldPrint ?? true
  });
  const [activeSubTab, setActiveSubTab] = useState<'branding' | 'table' | 'signatures' | 'preview'>('branding');
  const [savedSuccess, setSavedSuccess] = useState(false);

  if (!isOpen) return null;

  const isBwBold = settings.bwBoldPrint !== false;
  const showAdditional9_10_College = settings.showAdditionalSubjectFor9_10_College !== false;

  const handleReset = () => {
    if (confirm('Reset marksheet layout to official standard defaults?')) {
      setSettings({ ...EXTENDED_DEFAULTS });
    }
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const normalizedSettings: ExtendedMarksheetSettings = {
      ...EXTENDED_DEFAULTS,
      ...settings,
      headerTitle: (settings.headerTitle || '').trim() || 'ACADEMIC TRANSCRIPT & MARKSHEET',
      footerTaglineText: (settings.footerTaglineText || '').trim(),
      bwBoldPrint: settings.bwBoldPrint !== false,
      showStudentPhoto: settings.showStudentPhoto !== false,
      showFatherMotherName: settings.showFatherMotherName !== false,
      showGroupSectionRoll: settings.showGroupSectionRoll !== false,
      showStudentId: settings.showStudentId !== false,
      showAdmissionId: settings.showAdmissionId !== false,
      showShift: settings.showShift !== false,
      showMergedGpaColumn: settings.showMergedGpaColumn !== false,
      showAdditionalSubjectFor9_10_College: settings.showAdditionalSubjectFor9_10_College !== false,
      showGpAbove2: settings.showGpAbove2 !== false,
      showFooterTagline: settings.showFooterTagline !== false
    };
    onSave(normalizedSettings as MarksheetSettings);
    setSavedSuccess(true);
    setTimeout(() => {
      setSavedSuccess(false);
      onClose();
    }, 1000);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 font-sans">
      <div className="bg-white rounded-2xl max-w-4xl w-full max-h-[92vh] flex flex-col shadow-2xl border border-gray-300 overflow-hidden text-xs">
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-gray-300 flex items-center justify-between bg-gradient-to-r from-blue-950 to-slate-900 text-white">
          <div className="flex items-center gap-2.5">
            <Sliders className="w-5 h-5 text-amber-400" />
            <div>
              <h3 className="text-base font-extrabold text-white tracking-wide">
                MARKSHEET DESIGN & LAYOUT SETTINGS
              </h3>
              <p className="text-[11px] font-semibold text-blue-100">
                English-only bold B&W print layout, configurable marksheet elements, and Class 9-10 / College additional subject rules.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-blue-100 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Sub-tabs */}
        <div className="flex items-center border-b border-gray-300 bg-gray-100 px-4 pt-2 gap-2 overflow-x-auto font-bold">
          <button
            type="button"
            onClick={() => setActiveSubTab('branding')}
            className={`px-3 py-2 font-extrabold border-b-2 flex items-center gap-1.5 transition-colors cursor-pointer ${
              activeSubTab === 'branding'
                ? 'border-blue-800 text-blue-950 bg-white rounded-t-lg'
                : 'border-transparent text-gray-700 hover:text-black'
            }`}
          >
            <Building className="w-3.5 h-3.5" />
            <span>Header & B&W Print</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveSubTab('table')}
            className={`px-3 py-2 font-extrabold border-b-2 flex items-center gap-1.5 transition-colors cursor-pointer ${
              activeSubTab === 'table'
                ? 'border-blue-800 text-blue-950 bg-white rounded-t-lg'
                : 'border-transparent text-gray-700 hover:text-black'
            }`}
          >
            <Table className="w-3.5 h-3.5" />
            <span>Marksheet Options & Table</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveSubTab('signatures')}
            className={`px-3 py-2 font-extrabold border-b-2 flex items-center gap-1.5 transition-colors cursor-pointer ${
              activeSubTab === 'signatures'
                ? 'border-blue-800 text-blue-950 bg-white rounded-t-lg'
                : 'border-transparent text-gray-700 hover:text-black'
            }`}
          >
            <FileCheck className="w-3.5 h-3.5" />
            <span>Signatures & Footer</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveSubTab('preview')}
            className={`px-3 py-2 font-extrabold border-b-2 flex items-center gap-1.5 transition-colors cursor-pointer ${
              activeSubTab === 'preview'
                ? 'border-blue-800 text-blue-950 bg-white rounded-t-lg'
                : 'border-transparent text-gray-700 hover:text-black'
            }`}
          >
            <Eye className="w-3.5 h-3.5 text-blue-800" />
            <span>Live Preview</span>
          </button>
        </div>

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4 font-bold text-gray-900">
          {savedSuccess && (
            <div className="bg-emerald-50 border border-emerald-400 text-emerald-900 p-3 rounded-xl font-extrabold flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-700" />
              <span>Marksheet design settings saved successfully for all marksheets!</span>
            </div>
          )}

          {/* TAB 1: HEADER & B&W PRINT */}
          {activeSubTab === 'branding' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-extrabold text-gray-900 mb-1">
                    Marksheet Header Title *
                  </label>
                  <input
                    type="text"
                    required
                    value={settings.headerTitle}
                    onChange={e => setSettings({ ...settings, headerTitle: e.target.value })}
                    className="w-full border border-gray-400 rounded-lg p-2 font-extrabold text-black"
                    placeholder="ACADEMIC TRANSCRIPT & MARKSHEET"
                  />
                </div>
                <div>
                  <label className="block font-extrabold text-gray-900 mb-1">
                    Exam / Session Subtitle
                  </label>
                  <input
                    type="text"
                    value={settings.headerSubtitle}
                    onChange={e => setSettings({ ...settings, headerSubtitle: e.target.value })}
                    className="w-full border border-gray-400 rounded-lg p-2 font-bold text-black"
                    placeholder="3RD SEMESTER EXAMINATION - Academic Session 2026"
                  />
                </div>
              </div>

              <div className="bg-slate-100 border-2 border-slate-800 rounded-xl p-3.5 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <Printer className="w-5 h-5 text-black shrink-0" />
                  <div>
                    <p className="font-extrabold text-black text-xs">
                      Black & White Bold English Print Mode (Recommended)
                    </p>
                    <p className="text-[11px] font-bold text-gray-800">
                      Keeps all English labels, grades, roll numbers, and borders bold and high-contrast for B&W printing.
                    </p>
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={isBwBold}
                  onChange={e => setSettings({ ...settings, bwBoldPrint: e.target.checked })}
                  className="w-5 h-5 rounded border-black text-black cursor-pointer"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 bg-gray-50 p-4 rounded-xl border border-gray-300">
                <div>
                  <label className="block font-extrabold text-gray-900 mb-1">
                    Accent Color
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={settings.themeColor}
                      onChange={e => setSettings({ ...settings, themeColor: e.target.value })}
                      className="w-9 h-9 rounded-lg border border-gray-400 cursor-pointer"
                    />
                    <input
                      type="text"
                      value={settings.themeColor}
                      onChange={e => setSettings({ ...settings, themeColor: e.target.value })}
                      className="w-24 border border-gray-400 rounded-lg p-1.5 font-mono text-center font-extrabold text-black"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-extrabold text-gray-900 mb-1">
                    Border Style
                  </label>
                  <select
                    value={settings.borderStyle}
                    onChange={e => setSettings({ ...settings, borderStyle: e.target.value as any })}
                    className="w-full border border-gray-400 rounded-lg p-2 bg-white font-bold text-black"
                  >
                    <option value="formal">Formal Academic (Double Border)</option>
                    <option value="modern">Modern Clean Frame</option>
                    <option value="classic">Classic Heavy Line</option>
                    <option value="minimal">Minimal Border</option>
                  </select>
                </div>

                <div>
                  <label className="block font-extrabold text-gray-900 mb-1">
                    Print Density
                  </label>
                  <select
                    value={settings.fontSize}
                    onChange={e => setSettings({ ...settings, fontSize: e.target.value as any })}
                    className="w-full border border-gray-400 rounded-lg p-2 bg-white font-bold text-black"
                  >
                    <option value="compact">Compact (Single A4 Fit)</option>
                    <option value="normal">Normal (Standard A4)</option>
                    <option value="spacious">Spacious</option>
                  </select>
                </div>
              </div>

              <div className="space-y-2 bg-blue-50/70 p-4 rounded-xl border border-blue-300">
                <span className="font-extrabold text-black block mb-2 uppercase text-[10px] tracking-wider">
                  Header Elements (Applied Across All Marksheets):
                </span>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  <label className="flex items-center gap-2 cursor-pointer font-bold text-black">
                    <input
                      type="checkbox"
                      checked={settings.showLogo}
                      onChange={e => setSettings({ ...settings, showLogo: e.target.checked })}
                      className="rounded border-gray-600 w-4 h-4"
                    />
                    <span>School Logo</span>
                  </label>

                  <label className="flex items-center gap-2 cursor-pointer font-bold text-black">
                    <input
                      type="checkbox"
                      checked={settings.showSchoolAddress}
                      onChange={e => setSettings({ ...settings, showSchoolAddress: e.target.checked })}
                      className="rounded border-gray-600 w-4 h-4"
                    />
                    <span>School Address</span>
                  </label>

                  <label className="flex items-center gap-2 cursor-pointer font-bold text-black">
                    <input
                      type="checkbox"
                      checked={settings.showEiin}
                      onChange={e => setSettings({ ...settings, showEiin: e.target.checked })}
                      className="rounded border-gray-600 w-4 h-4"
                    />
                    <span>EIIN Number</span>
                  </label>

                  <label className="flex items-center gap-2 cursor-pointer font-bold text-black">
                    <input
                      type="checkbox"
                      checked={settings.showInstituteCode}
                      onChange={e => setSettings({ ...settings, showInstituteCode: e.target.checked })}
                      className="rounded border-gray-600 w-4 h-4"
                    />
                    <span>Institute Code</span>
                  </label>

                  <label className="flex items-center gap-2 cursor-pointer font-bold text-black">
                    <input
                      type="checkbox"
                      checked={settings.showBoardName}
                      onChange={e => setSettings({ ...settings, showBoardName: e.target.checked })}
                      className="rounded border-gray-600 w-4 h-4"
                    />
                    <span>Board Name</span>
                  </label>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: MARKSHEET OPTIONS & TABLE */}
          {activeSubTab === 'table' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-extrabold text-gray-900 mb-1">
                    Student Info Columns
                  </label>
                  <select
                    value={settings.studentInfoColumns}
                    onChange={e => setSettings({ ...settings, studentInfoColumns: Number(e.target.value) as 2 | 3 })}
                    className="w-full border border-gray-400 rounded-lg p-2 bg-white font-bold text-black"
                  >
                    <option value={2}>2 Columns (Name, Parents, Class / Roll, Group, Section)</option>
                    <option value={3}>3 Columns (Extended Student Info)</option>
                  </select>
                </div>

                <div>
                  <label className="block font-extrabold text-gray-900 mb-1">
                    Paper Size
                  </label>
                  <select
                    value={settings.pageSize}
                    onChange={e => setSettings({ ...settings, pageSize: e.target.value as any })}
                    className="w-full border border-gray-400 rounded-lg p-2 bg-white font-bold text-black"
                  >
                    <option value="A4">A4 Portrait</option>
                    <option value="Letter">US Letter</option>
                  </select>
                </div>
              </div>

              <div className="bg-gray-50 p-4 rounded-xl border border-gray-300 space-y-2.5">
                <span className="font-extrabold text-black block uppercase text-[10px] tracking-wider">
                  Student Information Options (Show / Hide):
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <label className="flex items-center gap-2 cursor-pointer font-bold text-black">
                    <input
                      type="checkbox"
                      checked={settings.showStudentPhoto !== false}
                      onChange={e => setSettings({ ...settings, showStudentPhoto: e.target.checked })}
                      className="rounded border-gray-600 w-4 h-4"
                    />
                    <span>Student Photo</span>
                  </label>

                  <label className="flex items-center gap-2 cursor-pointer font-bold text-black">
                    <input
                      type="checkbox"
                      checked={settings.showFatherMotherName !== false}
                      onChange={e => setSettings({ ...settings, showFatherMotherName: e.target.checked })}
                      className="rounded border-gray-600 w-4 h-4"
                    />
                    <span>Father & Mother Name</span>
                  </label>

                  <label className="flex items-center gap-2 cursor-pointer font-bold text-black">
                    <input
                      type="checkbox"
                      checked={settings.showGroupSectionRoll !== false}
                      onChange={e => setSettings({ ...settings, showGroupSectionRoll: e.target.checked })}
                      className="rounded border-gray-600 w-4 h-4"
                    />
                    <span>Roll, Group & Section</span>
                  </label>

                  <label className="flex items-center gap-2 cursor-pointer font-bold text-black">
                    <input
                      type="checkbox"
                      checked={settings.showStudentId !== false}
                      onChange={e => setSettings({ ...settings, showStudentId: e.target.checked })}
                      className="rounded border-gray-600 w-4 h-4"
                    />
                    <span>Student ID</span>
                  </label>

                  <label className="flex items-center gap-2 cursor-pointer font-bold text-black">
                    <input
                      type="checkbox"
                      checked={settings.showAdmissionId !== false}
                      onChange={e => setSettings({ ...settings, showAdmissionId: e.target.checked })}
                      className="rounded border-gray-600 w-4 h-4"
                    />
                    <span>Admission ID</span>
                  </label>

                  <label className="flex items-center gap-2 cursor-pointer font-bold text-black">
                    <input
                      type="checkbox"
                      checked={settings.showShift !== false}
                      onChange={e => setSettings({ ...settings, showShift: e.target.checked })}
                      className="rounded border-gray-600 w-4 h-4"
                    />
                    <span>Shift</span>
                  </label>
                </div>
              </div>

              <div className="bg-gray-50 p-4 rounded-xl border border-gray-300 space-y-3">
                <span className="font-extrabold text-black block uppercase text-[10px] tracking-wider">
                  Marks Table, Additional Subject & Summary Options:
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="flex items-center gap-2 cursor-pointer font-bold text-black">
                    <input
                      type="checkbox"
                      checked={settings.showComponentBreakdown}
                      onChange={e => setSettings({ ...settings, showComponentBreakdown: e.target.checked })}
                      className="rounded border-gray-600 w-4 h-4"
                    />
                    <span>Subject Component Columns (CQ, MCQ, Practical)</span>
                  </label>

                  <label className="flex items-center gap-2 cursor-pointer font-bold text-black">
                    <input
                      type="checkbox"
                      checked={settings.showGradePoint}
                      onChange={e => setSettings({ ...settings, showGradePoint: e.target.checked })}
                      className="rounded border-gray-600 w-4 h-4"
                    />
                    <span>Letter Grade & Grade Point (GP) Columns</span>
                  </label>

                  <label className="flex items-center gap-2 cursor-pointer font-bold text-black">
                    <input
                      type="checkbox"
                      checked={settings.showMergedGpaColumn !== false}
                      onChange={e => setSettings({ ...settings, showMergedGpaColumn: e.target.checked })}
                      className="rounded border-gray-600 w-4 h-4"
                    />
                    <span>Side Merged GPA Box in Table</span>
                  </label>

                  <label className="flex items-center gap-2 cursor-pointer font-bold text-black">
                    <input
                      type="checkbox"
                      checked={showAdditional9_10_College}
                      onChange={e => setSettings({ ...settings, showAdditionalSubjectFor9_10_College: e.target.checked })}
                      className="rounded border-gray-600 w-4 h-4"
                    />
                    <span>Additional Subject (Class 9, 10 & College Only)</span>
                  </label>

                  <label className="flex items-center gap-2 cursor-pointer font-bold text-black">
                    <input
                      type="checkbox"
                      checked={settings.showGpAbove2 !== false}
                      onChange={e => setSettings({ ...settings, showGpAbove2: e.target.checked })}
                      className="rounded border-gray-600 w-4 h-4"
                    />
                    <span>GP Above 2.00 Box (Class 9, 10 & College)</span>
                  </label>

                  <label className="flex items-center gap-2 cursor-pointer font-bold text-black">
                    <input
                      type="checkbox"
                      checked={settings.showResultStatus}
                      onChange={e => setSettings({ ...settings, showResultStatus: e.target.checked })}
                      className="rounded border-gray-600 w-4 h-4"
                    />
                    <span>Result Status (PASSED / FAILED)</span>
                  </label>

                  <label className="flex items-center gap-2 cursor-pointer font-bold text-black">
                    <input
                      type="checkbox"
                      checked={settings.showMeritPosition !== false}
                      onChange={e => setSettings({ ...settings, showMeritPosition: e.target.checked })}
                      className="rounded border-gray-600 w-4 h-4"
                    />
                    <span>Merit Position</span>
                  </label>

                  <label className="flex items-center gap-2 cursor-pointer font-bold text-black">
                    <input
                      type="checkbox"
                      checked={settings.showGradingScaleTable}
                      onChange={e => setSettings({ ...settings, showGradingScaleTable: e.target.checked })}
                      className="rounded border-gray-600 w-4 h-4"
                    />
                    <span>Grading Scale Reference</span>
                  </label>
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: SIGNATURES & FOOTER */}
          {activeSubTab === 'signatures' && (
            <div className="space-y-4">
              <div className="flex flex-wrap gap-6">
                <label className="flex items-center gap-2 cursor-pointer font-extrabold text-black">
                  <input
                    type="checkbox"
                    checked={settings.showSignatures}
                    onChange={e => setSettings({ ...settings, showSignatures: e.target.checked })}
                    className="rounded border-gray-600 w-4 h-4"
                  />
                  <span>Show Signature Lines</span>
                </label>

                <label className="flex items-center gap-2 cursor-pointer font-extrabold text-black">
                  <input
                    type="checkbox"
                    checked={settings.showFooterTagline !== false}
                    onChange={e => setSettings({ ...settings, showFooterTagline: e.target.checked })}
                    className="rounded border-gray-600 w-4 h-4"
                  />
                  <span>Show Bottom Tagline</span>
                </label>
              </div>

              {settings.showSignatures && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-gray-50 p-4 rounded-xl border border-gray-300">
                  <div>
                    <label className="block font-extrabold text-gray-900 mb-1">
                      Left Signature Title
                    </label>
                    <input
                      type="text"
                      value={settings.signature1Title}
                      onChange={e => setSettings({ ...settings, signature1Title: e.target.value })}
                      className="w-full border border-gray-400 rounded-lg p-2 font-extrabold text-black"
                      placeholder="Class Teacher"
                    />
                  </div>
                  <div>
                    <label className="block font-extrabold text-gray-900 mb-1">
                      Center Signature Title
                    </label>
                    <input
                      type="text"
                      value={settings.signature2Title}
                      onChange={e => setSettings({ ...settings, signature2Title: e.target.value })}
                      className="w-full border border-gray-400 rounded-lg p-2 font-extrabold text-black"
                      placeholder="Head Teacher"
                    />
                  </div>
                  <div>
                    <label className="block font-extrabold text-gray-900 mb-1">
                      Right Signature Title
                    </label>
                    <input
                      type="text"
                      value={settings.signature3Title}
                      onChange={e => setSettings({ ...settings, signature3Title: e.target.value })}
                      className="w-full border border-gray-400 rounded-lg p-2 font-extrabold text-black"
                      placeholder="Controller of Examinations"
                    />
                  </div>
                </div>
              )}

              {settings.showFooterTagline !== false && (
                <div>
                  <label className="block font-extrabold text-gray-900 mb-1">
                    Footer Tagline (English)
                  </label>
                  <input
                    type="text"
                    value={settings.footerTaglineText || ''}
                    onChange={e => setSettings({ ...settings, footerTaglineText: e.target.value })}
                    className="w-full border border-gray-400 rounded-lg p-2 font-extrabold text-black"
                    placeholder="Education Builds a Better Tomorrow"
                  />
                </div>
              )}
            </div>
          )}

          {/* TAB 4: LIVE PREVIEW */}
          {activeSubTab === 'preview' && (
            <div className="bg-gray-100 p-4 rounded-xl border border-gray-300 overflow-x-auto">
              <div
                className={`bg-white mx-auto p-5 max-w-2xl text-black ${
                  isBwBold ? 'font-extrabold' : 'font-bold'
                } ${
                  settings.borderStyle === 'formal'
                    ? 'border-4 border-double border-black'
                    : settings.borderStyle === 'modern'
                    ? 'border-2 border-black rounded-xl'
                    : settings.borderStyle === 'classic'
                    ? 'border-2 border-black'
                    : 'border border-gray-800'
                }`}
              >
                <div className="flex items-center justify-between gap-3 border-b-2 border-black pb-3 mb-3">
                  {settings.showLogo && schoolSettings.logoUrl && (
                    <img
                      src={schoolSettings.logoUrl}
                      alt="School Logo"
                      className="w-14 h-14 object-contain shrink-0"
                    />
                  )}
                  <div className="flex-1 text-center">
                    <h2 className="text-base font-black uppercase tracking-tight text-black">
                      {schoolSettings.nameEn || 'INSTITUTION NAME'}
                    </h2>
                    {settings.showSchoolAddress && (
                      <p className="text-[10px] font-extrabold text-black">{schoolSettings.address}</p>
                    )}
                    <div className="text-[9.5px] font-extrabold text-black flex flex-wrap justify-center gap-2 mt-0.5">
                      {settings.showEiin && <span>EIIN: {schoolSettings.eiin || '188245'}</span>}
                      {settings.showInstituteCode && <span>Code: {schoolSettings.instituteCode || 'S-555'}</span>}
                      {settings.showBoardName && <span>Board: {schoolSettings.boardName || 'Bangladesh'}</span>}
                    </div>
                    <div className="inline-block mt-1.5 px-4 py-0.5 rounded-full bg-black text-white font-black text-[10px] uppercase tracking-wider">
                      {settings.headerTitle || 'ACADEMIC TRANSCRIPT & MARKSHEET'}
                    </div>
                    {settings.headerSubtitle && (
                      <p className="text-[10px] font-extrabold text-black mt-1">{settings.headerSubtitle}</p>
                    )}
                  </div>
                </div>

                <div className="flex gap-3 mb-3 items-stretch">
                  <div className="flex-1 border-2 border-black rounded-lg p-2.5 bg-gray-50 grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1 text-[10.5px] font-extrabold text-black">
                    <div>
                      <p>Student Name : Md. Mirabul Hossen</p>
                      {settings.showFatherMotherName !== false && (
                        <>
                          <p>Father&apos;s Name : Md. Aopal Mia</p>
                          <p>Mother&apos;s Name : Mst. Mazada Begum</p>
                        </>
                      )}
                      {settings.showGroupSectionRoll !== false && <p>Section : A</p>}
                      {settings.showStudentId !== false && <p>Student ID : STU-2026-001</p>}
                      {settings.showAdmissionId !== false && <p>Admission ID : ADM-2026-001</p>}
                    </div>
                    <div>
                      <p>Class : Ten (Class 9/10/College sample)</p>
                      {settings.showGroupSectionRoll !== false && (
                        <>
                          <p>Roll No. : 01</p>
                          <p>Group : Science</p>
                        </>
                      )}
                      {settings.showShift !== false && <p>Shift : Morning</p>}
                    </div>
                  </div>
                  {settings.showStudentPhoto !== false && (
                    <div className="w-20 border-2 border-black rounded-lg flex items-center justify-center text-[9px] font-black text-black bg-gray-100 shrink-0">
                      PHOTO
                    </div>
                  )}
                </div>

                <div className="flex gap-2 mb-3">
                  <table className="flex-1 text-[10px] border-collapse border-2 border-black font-extrabold text-black">
                    <thead>
                      <tr className="bg-gray-200 border-b-2 border-black">
                        <th className="p-1.5 border-r border-black text-center">Sl. No.</th>
                        <th className="p-1.5 border-r border-black text-left">Subject Name</th>
                        <th className="p-1.5 border-r border-black text-center">Full Marks</th>
                        {settings.showComponentBreakdown && (
                          <>
                            <th className="p-1.5 border-r border-black text-center">CQ</th>
                            <th className="p-1.5 border-r border-black text-center">MCQ</th>
                            <th className="p-1.5 border-r border-black text-center">Prac</th>
                          </>
                        )}
                        <th className="p-1.5 border-r border-black text-center">Obtained Marks</th>
                        {settings.showGradePoint && (
                          <>
                            <th className="p-1.5 border-r border-black text-center">Letter Grade</th>
                            <th className="p-1.5 text-center">Grade Point</th>
                          </>
                        )}
                      </tr>
                    </thead>
                    <tbody>
                      <tr className="border-b border-black">
                        <td className="p-1.5 border-r border-black text-center">1</td>
                        <td className="p-1.5 border-r border-black">English</td>
                        <td className="p-1.5 border-r border-black text-center">100</td>
                        {settings.showComponentBreakdown && (
                          <>
                            <td className="p-1.5 border-r border-black text-center">55</td>
                            <td className="p-1.5 border-r border-black text-center">25</td>
                            <td className="p-1.5 border-r border-black text-center">-</td>
                          </>
                        )}
                        <td className="p-1.5 border-r border-black text-center">80</td>
                        {settings.showGradePoint && (
                          <>
                            <td className="p-1.5 border-r border-black text-center">A+</td>
                            <td className="p-1.5 text-center">5.00</td>
                          </>
                        )}
                      </tr>
                    </tbody>
                  </table>

                  {settings.showMergedGpaColumn !== false && (
                    <div className="w-20 border-2 border-black bg-gray-100 flex flex-col items-center justify-center p-1.5 text-center font-black text-black">
                      <span className="text-[10px] border-b border-black w-full pb-1 mb-1">GPA</span>
                      <span className="text-xs">5.00</span>
                      <span className="text-[10px]">(A+)</span>
                    </div>
                  )}
                </div>

                {showAdditional9_10_College && (
                  <div className="flex items-stretch gap-2 mb-3">
                    <div className="flex-1 border-2 border-black">
                      <div className="bg-black text-white px-2 py-0.5 text-[9.5px] font-black">
                        Additional Subject (Class 9, 10 &amp; College Only)
                      </div>
                      <table className="w-full text-[9.5px] border-collapse font-extrabold text-black">
                        <thead>
                          <tr className="bg-gray-200 border-b border-black">
                            <th className="p-1 border-r border-black text-left">Subject Name</th>
                            <th className="p-1 border-r border-black text-center">Letter Grade</th>
                            <th className="p-1 text-center">Grade Point</th>
                          </tr>
                        </thead>
                        <tbody>
                          <tr>
                            <td className="p-1 border-r border-black">Higher Mathematics</td>
                            <td className="p-1 border-r border-black text-center">A</td>
                            <td className="p-1 text-center">5.00</td>
                          </tr>
                        </tbody>
                      </table>
                    </div>
                    {settings.showGpAbove2 !== false && (
                      <div className="w-28 border-2 border-black bg-gray-100 flex flex-col items-center justify-center p-1.5 text-center font-black text-black">
                        <span className="text-[9.5px]">GP above 2.00</span>
                        <span className="text-xs mt-0.5">2.00</span>
                      </div>
                    )}
                  </div>
                )}

                <div className="border-2 border-black bg-gray-100 p-2 rounded flex flex-wrap justify-between items-center gap-2 text-[10.5px] font-black text-black mb-5">
                  <span>Final GPA: 5.00 (A+)</span>
                  {settings.showResultStatus && <span>Result: PASSED</span>}
                  {settings.showMeritPosition !== false && <span>Merit Position: 1st</span>}
                </div>

                {settings.showSignatures && (
                  <div className="grid grid-cols-3 gap-4 pt-6 text-[9.5px] font-extrabold text-black text-center">
                    <div className="border-t-2 border-black pt-1">{settings.signature1Title || 'Class Teacher'}</div>
                    <div className="border-t-2 border-black pt-1">{settings.signature2Title || 'Head Teacher'}</div>
                    <div className="border-t-2 border-black pt-1">
                      {settings.signature3Title || 'Controller of Examinations'}
                    </div>
                  </div>
                )}

                {settings.showFooterTagline !== false && settings.footerTaglineText && (
                  <div className="mt-4 pt-2 border-t-2 border-black text-center text-[10px] font-black uppercase tracking-wider text-black">
                    {settings.footerTaglineText}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="p-4 border-t border-gray-300 bg-gray-100 flex items-center justify-between font-bold">
          <button
            type="button"
            onClick={handleReset}
            className="text-black hover:text-red-700 font-extrabold flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-gray-400 bg-white hover:border-red-500 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset Defaults</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 border border-gray-400 bg-white rounded-xl text-black font-extrabold hover:bg-gray-200 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSave}
              className="px-5 py-2 bg-black hover:bg-gray-800 text-white font-extrabold rounded-xl flex items-center gap-1.5 shadow-md cursor-pointer"
            >
              <Save className="w-4 h-4" />
              <span>Save Marksheet Design</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
