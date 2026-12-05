import React, { useState, useEffect } from 'react';
import { compressImage } from '../utils/imageCompressor';
import {
  X,
  Upload,
  Lock,
  UserCheck,
  ShieldCheck,
  Eye,
  EyeOff,
  CheckCircle2,
  AlertCircle,
  Key,
  Camera,
  Trash2,
  Save,
  Sparkles,
  AtSign,
  Send,
  Timer,
  Mail,
  ArrowLeft,
  RotateCcw
} from 'lucide-react';
import {
  AppDatabase,
  logAuditAction,
  saveDatabase,
  DESIGNATED_SUPER_ADMIN_ID,
  updateSuperAdminProfileServer,
  updateSuperAdminPasswordServer,
  requestUsernameChangeServer,
  verifyUsernameChangeServer,
  clearSession
} from '../services/storage';

interface SuperAdminProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
  db: AppDatabase;
  onUpdateDb: (updated: AppDatabase) => void;
  onLogout?: () => void;
  initialTab?: 'profile' | 'password' | 'username';
}

function maskEmail(email: string): string {
  if (!email || !email.includes('@')) return '******';
  const [local, domain] = email.split('@');
  if (local.length <= 2) return `${local[0]}***@${domain}`;
  return `${local[0]}***${local[local.length - 1]}@${domain}`;
}

export const SuperAdminProfileModal: React.FC<SuperAdminProfileModalProps> = ({
  isOpen,
  onClose,
  db,
  onUpdateDb,
  onLogout,
  initialTab = 'profile'
}) => {
  // Determine target user: prefer currently logged-in user, fallback to Super Admin
  const activeUser =
    db.currentUser ||
    db.users.find(
      u => u.username === DESIGNATED_SUPER_ADMIN_ID || (u.mobileNumber && u.mobileNumber === DESIGNATED_SUPER_ADMIN_ID)
    ) ||
    db.users[0];

  const isSuperAdmin = activeUser?.role === 'Super Admin';

  const [activeTab, setActiveTab] = useState<'profile' | 'password' | 'username'>(initialTab);

  // Sync tab if initialTab changes when opening
  useEffect(() => {
    if (isOpen && initialTab) {
      setActiveTab(initialTab);
    }
  }, [isOpen, initialTab]);

  // Profile Form State
  const [fullName, setFullName] = useState(activeUser?.fullName || 'Md. Mirabul Hossen');
  const [email, setEmail] = useState(activeUser?.email || '123mirabulh@gmail.com');
  const [photoPreview, setPhotoPreview] = useState<string>(activeUser?.avatar || '');

  // Password Form State
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  // Change Username Form State
  const [usernameStep, setUsernameStep] = useState<'input' | 'verify'>('input');
  const [usernameCurrentPassword, setUsernameCurrentPassword] = useState('');
  const [showUsernameCurrentPassword, setShowUsernameCurrentPassword] = useState(false);
  const [newUsernameInput, setNewUsernameInput] = useState('');
  const [otpCodeInput, setOtpCodeInput] = useState('');
  const [isSendingOtp, setIsSendingOtp] = useState(false);
  const [isVerifyingOtp, setIsVerifyingOtp] = useState(false);
  const [maskedEmailAddress, setMaskedEmailAddress] = useState('');
  const [countdownSeconds, setCountdownSeconds] = useState(300);
  const [remainingAttempts, setRemainingAttempts] = useState<number | null>(null);
  const [usernameSuccessToast, setUsernameSuccessToast] = useState('');
  const [usernameErrorToast, setUsernameErrorToast] = useState('');

  // Status & feedback for general tabs
  const [successMessage, setSuccessMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  // Active 5-minute countdown timer effect for OTP verification
  useEffect(() => {
    let interval: any = null;
    if (isOpen && activeTab === 'username' && usernameStep === 'verify' && countdownSeconds > 0) {
      interval = setInterval(() => {
        setCountdownSeconds(prev => {
          if (prev <= 1) {
            clearInterval(interval);
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    }
    return () => {
      if (interval) clearInterval(interval);
    };
  }, [isOpen, activeTab, usernameStep, countdownSeconds]);

  if (!isOpen) return null;

  // Format seconds into MM:SS
  const formatTime = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  // Handle Photo Upload (Auto-Compressed to 300x300, 25-35 KB)
  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setErrorMessage('Please select a valid image file (PNG, JPG, or JPEG).');
      return;
    }

    try {
      setErrorMessage('');
      const compressed = await compressImage(file, 300, 300, 0.8);
      setPhotoPreview(compressed);
    } catch (err: any) {
      setErrorMessage(err?.message || 'Failed to process and compress profile photo.');
    }
  };

  const handleRemovePhoto = () => {
    setPhotoPreview('');
  };

  // Save Profile Photo & Info
  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');
    setSuccessMessage('');
    setIsSaving(true);

    try {
      const updatedUsers = db.users.map(u => {
        if (u.id === activeUser.id) {
          return {
            ...u,
            fullName: fullName.trim() || u.fullName,
            email: email.trim() || u.email,
            avatar: photoPreview
          };
        }
        return u;
      });

      const updatedCurrentUser =
        db.currentUser && db.currentUser.id === activeUser.id
          ? {
              ...db.currentUser,
              fullName: fullName.trim() || db.currentUser.fullName,
              email: email.trim() || db.currentUser.email,
              avatar: photoPreview
            }
          : db.currentUser;

      let updatedDb: AppDatabase = {
        ...db,
        users: updatedUsers,
        currentUser: updatedCurrentUser
      };

      updatedDb = logAuditAction(
        updatedDb,
        'PROFILE_UPDATE',
        `User ${fullName} (${activeUser.username}) updated profile photo and contact details.`
      );

      saveDatabase(updatedDb);
      onUpdateDb(updatedDb);

      if (isSuperAdmin) {
        await updateSuperAdminProfileServer(photoPreview, fullName, email);
      }

      setSuccessMessage('Profile photo and details saved successfully!');
      setTimeout(() => setSuccessMessage(''), 3500);
    } catch (err: any) {
      setErrorMessage('Failed to save profile: ' + (err?.message || 'Unknown error'));
    } finally {
      setIsSaving(false);
    }
  };

  // Change Password
  const handleSavePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');
    setSuccessMessage('');

    if (!currentPassword) {
      setErrorMessage('Please enter your current password.');
      return;
    }

    if (!newPassword || newPassword.length < 6) {
      setErrorMessage('New password must be at least 6 characters long.');
      return;
    }

    if (newPassword !== confirmPassword) {
      setErrorMessage('New password and confirmation do not match.');
      return;
    }

    setIsSaving(true);

    try {
      const updatedUsers = db.users.map(u => {
        if (u.id === activeUser.id) {
          return {
            ...u,
            password: newPassword
          };
        }
        return u;
      });

      const updatedCurrentUser =
        db.currentUser && db.currentUser.id === activeUser.id
          ? { ...db.currentUser, password: newPassword }
          : db.currentUser;

      let updatedDb: AppDatabase = {
        ...db,
        users: updatedUsers,
        currentUser: updatedCurrentUser
      };

      updatedDb = logAuditAction(
        updatedDb,
        'PASSWORD_UPDATE',
        `User ${activeUser.fullName} (${activeUser.username}) updated their account password.`
      );

      saveDatabase(updatedDb);
      onUpdateDb(updatedDb);

      if (isSuperAdmin) {
        await updateSuperAdminPasswordServer(currentPassword, newPassword);
      }

      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setSuccessMessage('Password updated successfully! Your new password is now active.');
      setTimeout(() => setSuccessMessage(''), 4000);
    } catch (err: any) {
      setErrorMessage('Failed to update password: ' + (err?.message || 'Unknown error'));
    } finally {
      setIsSaving(false);
    }
  };

  // Step 1: Request Username Change OTP
  const handleRequestOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setUsernameErrorToast('');
    setUsernameSuccessToast('');

    const cleanUser = newUsernameInput.trim();
    if (!usernameCurrentPassword) {
      setUsernameErrorToast('Please enter your current password.');
      return;
    }
    if (!cleanUser) {
      setUsernameErrorToast('Please enter a new username.');
      return;
    }
    if (cleanUser.length < 3 || cleanUser.length > 30) {
      setUsernameErrorToast('New username must be between 3 and 30 characters in length.');
      return;
    }
    if (!/^[a-zA-Z0-9_\-\.\+]+$/.test(cleanUser)) {
      setUsernameErrorToast('Username may only contain letters, numbers, hyphens, periods, and underscores.');
      return;
    }
    if (cleanUser.toLowerCase() === String(activeUser?.username || '').toLowerCase()) {
      setUsernameErrorToast('New username cannot be identical to your current username.');
      return;
    }

    setIsSendingOtp(true);
    try {
      const res = await requestUsernameChangeServer(usernameCurrentPassword, cleanUser);
      if (res.success) {
        setMaskedEmailAddress(res.email || maskEmail(activeUser?.email || ''));
        setCountdownSeconds(res.expiresInSeconds || 300);
        setUsernameStep('verify');
        setRemainingAttempts(null);
        setOtpCodeInput('');
        setUsernameSuccessToast(res.message || `Verification code sent to ${res.email || 'your email'}.`);
        setTimeout(() => setUsernameSuccessToast(''), 6000);
      } else {
        setUsernameErrorToast(res.error || 'Failed to request username change.');
      }
    } catch (err: any) {
      setUsernameErrorToast(err?.message || 'Network error requesting verification code.');
    } finally {
      setIsSendingOtp(false);
    }
  };

  // Step 2: Resend OTP (enabled only after countdown expires)
  const handleResendOtp = async () => {
    if (countdownSeconds > 0 || isSendingOtp) return;
    setUsernameErrorToast('');
    setUsernameSuccessToast('');
    setIsSendingOtp(true);

    try {
      const res = await requestUsernameChangeServer(usernameCurrentPassword, newUsernameInput.trim());
      if (res.success) {
        setCountdownSeconds(res.expiresInSeconds || 300);
        setRemainingAttempts(null);
        setOtpCodeInput('');
        setUsernameSuccessToast('A fresh verification code has been dispatched to your email.');
        setTimeout(() => setUsernameSuccessToast(''), 5000);
      } else {
        setUsernameErrorToast(res.error || 'Failed to resend verification code.');
      }
    } catch (err: any) {
      setUsernameErrorToast(err?.message || 'Network error resending verification code.');
    } finally {
      setIsSendingOtp(false);
    }
  };

  // Step 2: Verify OTP and Commit Username Change
  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setUsernameErrorToast('');
    setUsernameSuccessToast('');

    const cleanOtp = otpCodeInput.trim().replace(/[\s-]/g, '');
    if (!cleanOtp) {
      setUsernameErrorToast('Please enter the 6-digit OTP verification code.');
      return;
    }
    if (cleanOtp.length !== 6 || !/^\d{6}$/.test(cleanOtp)) {
      setUsernameErrorToast('Please enter a valid 6-digit numeric OTP code.');
      return;
    }

    setIsVerifyingOtp(true);
    try {
      const res = await verifyUsernameChangeServer(cleanOtp);
      if (res.success) {
        const committedUsername = res.newUsername || newUsernameInput.trim();
        setUsernameSuccessToast(
          `Username successfully updated to "${committedUsername}"! Active session terminated. Redirecting to login...`
        );

        // Update local database without touching immutable user IDs or relationships
        const updatedUsers = db.users.map(u => {
          if (u.id === activeUser.id) {
            return {
              ...u,
              username: committedUsername,
              pending_username: null,
              username_reset_otp: null,
              username_otp_expires_at: null,
              username_otp_attempts: 0
            };
          }
          return u;
        });

        const updatedDb: AppDatabase = {
          ...db,
          users: updatedUsers,
          currentUser: null,
          isAuthenticated: false
        };

        saveDatabase(updatedDb);
        onUpdateDb(updatedDb);
        clearSession();

        // Redirect to login after brief success notification
        setTimeout(() => {
          if (onLogout) {
            onLogout();
          } else {
            window.location.reload();
          }
        }, 1800);
      } else {
        setUsernameErrorToast(res.error || 'Invalid OTP code.');
        if (res.remainingAttempts !== undefined) {
          setRemainingAttempts(res.remainingAttempts);
        }
        if (
          res.error?.includes('invalidated') ||
          res.error?.includes('Maximum') ||
          res.error?.includes('expired')
        ) {
          setTimeout(() => {
            setUsernameStep('input');
            setOtpCodeInput('');
          }, 3500);
        }
      }
    } catch (err: any) {
      setUsernameErrorToast(err?.message || 'Network error verifying verification code.');
    } finally {
      setIsVerifyingOtp(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl max-w-lg w-full shadow-2xl border border-gray-200 overflow-hidden flex flex-col text-xs max-h-[92vh]">
        {/* Header */}
        <div className="p-4 sm:p-5 bg-gradient-to-r from-blue-900 via-indigo-900 to-blue-950 text-white flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-yellow-400/20 border border-yellow-400/40 flex items-center justify-center text-yellow-400">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-bold text-white">
                  {isSuperAdmin ? 'Super Admin Profile & Security' : `${activeUser.role} Profile & Security`}
                </h3>
                {isSuperAdmin && (
                  <span className="text-[9px] bg-yellow-400 text-gray-950 font-black px-1.5 py-0.5 rounded">
                    Sole Owner
                  </span>
                )}
              </div>
              <p className="text-[11px] text-blue-200 mt-0.5">
                Current Username: <span className="font-mono text-white font-bold">{activeUser?.username}</span> (
                {activeUser?.fullName})
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-lg text-blue-200 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab selection */}
        <div className="flex items-center border-b border-gray-200 bg-gray-50 px-4 pt-2 gap-2 overflow-x-auto">
          <button
            type="button"
            onClick={() => {
              setActiveTab('profile');
              setErrorMessage('');
              setSuccessMessage('');
            }}
            className={`px-3 py-2 font-bold border-b-2 flex items-center gap-1.5 transition-colors cursor-pointer shrink-0 ${
              activeTab === 'profile'
                ? 'border-blue-600 text-blue-700 bg-white rounded-t-lg'
                : 'border-transparent text-gray-600 hover:text-gray-900'
            }`}
          >
            <Camera className="w-3.5 h-3.5" />
            <span>Profile Photo & Details</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTab('password');
              setErrorMessage('');
              setSuccessMessage('');
            }}
            className={`px-3 py-2 font-bold border-b-2 flex items-center gap-1.5 transition-colors cursor-pointer shrink-0 ${
              activeTab === 'password'
                ? 'border-blue-600 text-blue-700 bg-white rounded-t-lg'
                : 'border-transparent text-gray-600 hover:text-gray-900'
            }`}
          >
            <Lock className="w-3.5 h-3.5" />
            <span>Security Password</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTab('username');
              setUsernameErrorToast('');
              setUsernameSuccessToast('');
            }}
            className={`px-3 py-2 font-bold border-b-2 flex items-center gap-1.5 transition-colors cursor-pointer shrink-0 ${
              activeTab === 'username'
                ? 'border-blue-600 text-blue-700 bg-white rounded-t-lg'
                : 'border-transparent text-gray-600 hover:text-gray-900'
            }`}
          >
            <AtSign className="w-3.5 h-3.5" />
            <span>Change Username</span>
          </button>
        </div>

        {/* Body content */}
        <div className="p-5 overflow-y-auto space-y-4">
          {/* Global Messages for Profile / Password tabs */}
          {activeTab !== 'username' && successMessage && (
            <div className="p-3 bg-emerald-50 border border-emerald-300 text-emerald-800 rounded-xl font-bold flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{successMessage}</span>
            </div>
          )}

          {activeTab !== 'username' && errorMessage && (
            <div className="p-3 bg-red-50 border border-red-300 text-red-800 rounded-xl font-medium flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
              <span>{errorMessage}</span>
            </div>
          )}

          {/* TAB 1: PROFILE & PHOTO */}
          {activeTab === 'profile' && (
            <form onSubmit={handleSaveProfile} className="space-y-4">
              {/* Photo Upload Box */}
              <div className="flex items-center gap-4 p-4 bg-gray-50 rounded-xl border border-gray-200">
                <div className="w-20 h-20 rounded-2xl bg-white border-2 border-indigo-200 flex items-center justify-center overflow-hidden shrink-0 shadow-sm relative group">
                  {photoPreview ? (
                    <img src={photoPreview} alt={fullName} className="w-full h-full object-cover" />
                  ) : (
                    <div className="w-full h-full bg-indigo-50 flex items-center justify-center font-black text-2xl text-indigo-400">
                      {fullName?.charAt(0) || 'U'}
                    </div>
                  )}
                </div>

                <div className="space-y-2">
                  <div className="flex items-center gap-2">
                    <label className="px-3 py-1.5 bg-blue-600 hover:bg-blue-500 text-white font-bold rounded-lg cursor-pointer flex items-center gap-1.5 shadow-xs transition-colors">
                      <Upload className="w-3.5 h-3.5" />
                      <span>Upload Photo</span>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        onChange={handlePhotoUpload}
                        className="hidden"
                      />
                    </label>

                    {photoPreview && (
                      <button
                        type="button"
                        onClick={handleRemovePhoto}
                        className="px-3 py-1.5 border border-red-300 text-red-600 hover:bg-red-50 font-bold rounded-lg cursor-pointer flex items-center gap-1.5 transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Remove</span>
                      </button>
                    )}
                  </div>
                  <p className="text-[11px] text-gray-500">
                    Supports JPG, PNG, WEBP (Auto-optimized to 300x300px, 25-35 KB).
                  </p>
                </div>
              </div>

              {/* Full Name */}
              <div className="space-y-1">
                <label className="font-bold text-gray-700">Official Full Name</label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={e => setFullName(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg font-medium text-gray-900 focus:outline-hidden focus:ring-2 focus:ring-blue-500"
                />
              </div>

              {/* Email */}
              <div className="space-y-1">
                <label className="font-bold text-gray-700">Registered Email Address (for Security & OTP)</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg font-medium text-gray-900 focus:outline-hidden focus:ring-2 focus:ring-blue-500"
                />
                <p className="text-[10px] text-gray-500">
                  Password reset codes and username change OTP verification will be sent to this email.
                </p>
              </div>

              {/* Readonly info */}
              <div className="p-3 bg-blue-50 border border-blue-200 rounded-xl space-y-1 text-[11px] text-blue-900">
                <div className="flex justify-between">
                  <span className="font-semibold text-blue-700">Account Role:</span>
                  <strong className="font-bold">{activeUser?.role}</strong>
                </div>
                <div className="flex justify-between">
                  <span className="font-semibold text-blue-700">Current Username:</span>
                  <strong className="font-mono font-bold">{activeUser?.username}</strong>
                </div>
                <div className="flex justify-between">
                  <span className="font-semibold text-blue-700">Unique User ID:</span>
                  <span className="font-mono text-gray-600">{activeUser?.id}</span>
                </div>
              </div>

              <div className="pt-2 flex justify-end gap-2 border-t">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 border border-gray-300 rounded-lg text-gray-700 font-bold hover:bg-gray-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="px-5 py-2 bg-blue-600 hover:bg-blue-500 text-white font-bold rounded-lg flex items-center gap-1.5 shadow-md cursor-pointer disabled:opacity-50"
                >
                  <Save className="w-4 h-4" />
                  <span>{isSaving ? 'Saving...' : 'Save Profile'}</span>
                </button>
              </div>
            </form>
          )}

          {/* TAB 2: SECURITY PASSWORD */}
          {activeTab === 'password' && (
            <form onSubmit={handleSavePassword} className="space-y-4">
              <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-amber-900 text-xs flex items-start gap-2">
                <Lock className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <p>
                  To change your password, provide your current active password followed by your desired new password.
                </p>
              </div>

              {/* Current Password */}
              <div className="space-y-1">
                <label className="font-bold text-gray-700">Current Password</label>
                <div className="relative">
                  <input
                    type={showCurrentPassword ? 'text' : 'password'}
                    required
                    placeholder="Enter current password"
                    value={currentPassword}
                    onChange={e => setCurrentPassword(e.target.value)}
                    className="w-full pr-9 pl-3 py-2 border border-gray-300 rounded-lg font-mono text-gray-900"
                  />
                  <button
                    type="button"
                    onClick={() => setShowCurrentPassword(!showCurrentPassword)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-700"
                  >
                    {showCurrentPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {/* New Password */}
              <div className="space-y-1">
                <label className="font-bold text-gray-700">New Password</label>
                <div className="relative">
                  <input
                    type={showNewPassword ? 'text' : 'password'}
                    required
                    placeholder="Minimum 6 characters"
                    value={newPassword}
                    onChange={e => setNewPassword(e.target.value)}
                    className="w-full pr-9 pl-3 py-2 border border-gray-300 rounded-lg font-mono text-gray-900"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPassword(!showNewPassword)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-700"
                  >
                    {showNewPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {/* Confirm Password */}
              <div className="space-y-1">
                <label className="font-bold text-gray-700">Confirm New Password</label>
                <div className="relative">
                  <input
                    type={showConfirmPassword ? 'text' : 'password'}
                    required
                    placeholder="Re-type new password"
                    value={confirmPassword}
                    onChange={e => setConfirmPassword(e.target.value)}
                    className="w-full pr-9 pl-3 py-2 border border-gray-300 rounded-lg font-mono text-gray-900"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-700"
                  >
                    {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="pt-2 flex justify-end gap-2 border-t">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 border border-gray-300 rounded-lg text-gray-700 font-bold hover:bg-gray-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="px-5 py-2 bg-indigo-600 hover:bg-indigo-500 text-white font-bold rounded-lg flex items-center gap-1.5 shadow-md cursor-pointer disabled:opacity-50"
                >
                  <Key className="w-4 h-4" />
                  <span>{isSaving ? 'Updating...' : 'Update Password'}</span>
                </button>
              </div>
            </form>
          )}

          {/* TAB 3: CHANGE USERNAME VIA EMAIL OTP */}
          {activeTab === 'username' && (
            <div className="space-y-4">
              {/* Toasts / Notifications */}
              {usernameSuccessToast && (
                <div className="p-3 bg-emerald-50 border border-emerald-300 text-emerald-800 rounded-xl font-bold flex items-start gap-2 animate-in fade-in">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <span>{usernameSuccessToast}</span>
                </div>
              )}

              {usernameErrorToast && (
                <div className="p-3 bg-red-50 border border-red-300 text-red-800 rounded-xl font-medium flex items-start gap-2 animate-in fade-in">
                  <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                  <div className="flex-1">
                    <span>{usernameErrorToast}</span>
                    {remainingAttempts !== null && remainingAttempts > 0 && (
                      <p className="text-[11px] font-bold text-red-700 mt-1">
                        Caution: {remainingAttempts} attempt(s) remaining before request cancellation.
                      </p>
                    )}
                  </div>
                </div>
              )}

              {/* STEP 1: INPUT MODE */}
              {usernameStep === 'input' && (
                <form onSubmit={handleRequestOtp} className="space-y-4">
                  {/* Explanatory Banner */}
                  <div className="p-3.5 bg-blue-50 border border-blue-200 rounded-xl space-y-1.5">
                    <div className="flex items-center gap-1.5 font-bold text-blue-900 text-xs">
                      <AtSign className="w-4 h-4 text-blue-600 shrink-0" />
                      <span>Two-Factor Username Modification</span>
                    </div>
                    <p className="text-[11px] text-blue-800 leading-relaxed">
                      For institutional data integrity, changing your username requires verifying your identity with your current password and a secure 6-digit OTP code sent to your registered email.
                    </p>
                  </div>

                  {/* Account Overview Card */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs">
                    <div>
                      <span className="text-[10px] uppercase font-bold text-slate-500 block">Current Username</span>
                      <strong className="font-mono text-sm font-bold text-slate-900">{activeUser?.username}</strong>
                    </div>
                    <div>
                      <span className="text-[10px] uppercase font-bold text-slate-500 block">Registered Email</span>
                      <strong className="font-mono text-xs font-semibold text-blue-700">
                        {activeUser?.email ? maskEmail(activeUser.email) : 'No email configured'}
                      </strong>
                    </div>
                  </div>

                  {/* Current Password Field */}
                  <div className="space-y-1">
                    <label className="font-bold text-gray-700 block text-xs">
                      Current Password <span className="text-red-500">*</span>
                    </label>
                    <div className="relative">
                      <input
                        type={showUsernameCurrentPassword ? 'text' : 'password'}
                        required
                        placeholder="Enter your current password"
                        value={usernameCurrentPassword}
                        onChange={e => setUsernameCurrentPassword(e.target.value)}
                        className="w-full pr-9 pl-3 py-2 border border-gray-300 rounded-lg font-mono text-gray-900 text-xs focus:ring-2 focus:ring-blue-500 focus:outline-hidden"
                      />
                      <button
                        type="button"
                        onClick={() => setShowUsernameCurrentPassword(!showUsernameCurrentPassword)}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-700 cursor-pointer"
                        tabIndex={-1}
                      >
                        {showUsernameCurrentPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  {/* New Username Field */}
                  <div className="space-y-1">
                    <label className="font-bold text-gray-700 block text-xs">
                      New Username <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="e.g., admin_main, principal2026, mirabul_admin"
                      value={newUsernameInput}
                      onChange={e => setNewUsernameInput(e.target.value)}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg font-mono text-gray-900 text-xs focus:ring-2 focus:ring-blue-500 focus:outline-hidden"
                    />
                    <p className="text-[11px] text-gray-500">
                      Must be 3-30 characters (letters, numbers, hyphens, and underscores only). Must be unique.
                    </p>
                  </div>

                  {/* Actions */}
                  <div className="pt-2 flex justify-end gap-2 border-t">
                    <button
                      type="button"
                      onClick={onClose}
                      className="px-4 py-2 border border-gray-300 rounded-lg text-gray-700 font-bold hover:bg-gray-50 cursor-pointer text-xs"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={isSendingOtp}
                      className="px-5 py-2 bg-blue-600 hover:bg-blue-500 text-white font-bold rounded-lg flex items-center gap-1.5 shadow-md cursor-pointer disabled:opacity-50 text-xs"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>{isSendingOtp ? 'Dispatching Code...' : 'Send Verification Code'}</span>
                    </button>
                  </div>
                </form>
              )}

              {/* STEP 2: VERIFICATION MODAL/FORM */}
              {usernameStep === 'verify' && (
                <form onSubmit={handleVerifyOtp} className="space-y-4">
                  {/* Verification Banner */}
                  <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-xl space-y-1">
                    <div className="flex items-center gap-1.5 font-bold text-emerald-900 text-xs">
                      <Mail className="w-4 h-4 text-emerald-600" />
                      <span>Verification Code Dispatched</span>
                    </div>
                    <p className="text-[11px] text-emerald-800 leading-relaxed">
                      A 6-digit numeric verification code was dispatched to{' '}
                      <strong className="font-mono text-emerald-950 font-bold">{maskedEmailAddress}</strong> for changing username to{' '}
                      <strong className="font-mono text-blue-900 font-bold">&quot;{newUsernameInput.trim()}&quot;</strong>.
                    </p>
                  </div>

                  {/* 5-Minute Countdown Timer Header */}
                  <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Timer className={`w-4 h-4 ${countdownSeconds > 0 ? 'text-blue-600' : 'text-rose-600'}`} />
                      <span className="text-xs font-semibold text-slate-700">Code Validity:</span>
                    </div>
                    {countdownSeconds > 0 ? (
                      <span className="font-mono font-bold text-sm bg-blue-100 text-blue-800 px-2.5 py-0.5 rounded-full border border-blue-200">
                        ⏱ {formatTime(countdownSeconds)}
                      </span>
                    ) : (
                      <span className="font-mono font-bold text-xs bg-rose-100 text-rose-800 px-2.5 py-0.5 rounded-full border border-rose-200">
                        Expired (00:00)
                      </span>
                    )}
                  </div>

                  {/* 6-Digit OTP Input Field */}
                  <div className="space-y-1.5 text-center">
                    <label className="font-bold text-gray-800 block text-xs">
                      Enter 6-Digit Numeric Verification Code
                    </label>
                    <div className="max-w-[240px] mx-auto">
                      <input
                        type="text"
                        maxLength={6}
                        autoFocus
                        required
                        placeholder="••••••"
                        value={otpCodeInput}
                        onChange={e => setOtpCodeInput(e.target.value.replace(/\D/g, ''))}
                        className="w-full text-center tracking-[0.4em] font-mono text-2xl font-black py-2.5 px-3 border-2 border-blue-400 focus:border-blue-600 rounded-xl bg-slate-50 text-slate-900 focus:bg-white focus:outline-hidden shadow-inner"
                      />
                    </div>
                    <p className="text-[11px] text-gray-500">
                      Check your email inbox and spam folder. 3 incorrect attempts will automatically invalidate this request.
                    </p>
                  </div>

                  {/* Action Buttons: Back, Resend OTP, and Verify & Update */}
                  <div className="pt-2 flex flex-wrap items-center justify-between gap-2 border-t">
                    <button
                      type="button"
                      onClick={() => {
                        setUsernameStep('input');
                        setUsernameErrorToast('');
                        setUsernameSuccessToast('');
                      }}
                      className="px-3 py-1.5 text-gray-600 hover:text-gray-900 font-bold flex items-center gap-1 text-xs cursor-pointer"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      <span>Back / Edit</span>
                    </button>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={countdownSeconds > 0 || isSendingOtp}
                        onClick={handleResendOtp}
                        className={`px-3 py-2 border rounded-lg font-bold flex items-center gap-1.5 text-xs transition-colors ${
                          countdownSeconds === 0 && !isSendingOtp
                            ? 'border-blue-400 text-blue-700 hover:bg-blue-50 cursor-pointer'
                            : 'border-gray-200 text-gray-400 cursor-not-allowed bg-gray-50'
                        }`}
                        title={countdownSeconds > 0 ? `Enabled in ${formatTime(countdownSeconds)}` : 'Resend code'}
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>{countdownSeconds > 0 ? `Resend (${formatTime(countdownSeconds)})` : 'Resend OTP'}</span>
                      </button>

                      <button
                        type="submit"
                        disabled={isVerifyingOtp || otpCodeInput.length !== 6}
                        className="px-5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-lg flex items-center gap-1.5 shadow-md cursor-pointer disabled:opacity-50 text-xs transition-colors"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        <span>{isVerifyingOtp ? 'Verifying...' : 'Verify & Update'}</span>
                      </button>
                    </div>
                  </div>
                </form>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
