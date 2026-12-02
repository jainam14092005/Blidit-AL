export function normalizeErrorMessage(error, fallback = 'Something went wrong. Please try again.') {
  if (!error) return fallback;
  const raw = typeof error === 'string' ? error : error.message || error.error_description || '';
  const lower = raw.toLowerCase();

  if (lower.includes('invalid login credentials')) {
    return 'Invalid email or password. Please check your credentials and try again.';
  }
  if (lower.includes('email not confirmed')) {
    return 'Email verification is pending. Please check your inbox and verify your email first.';
  }
  if (lower.includes('user already registered') || lower.includes('already exists')) {
    return 'An account with this email address already exists. Try signing in instead.';
  }
  if (lower.includes('weak') || (lower.includes('password') && lower.includes('at least'))) {
    return 'Password is too weak. Use at least 8 characters with uppercase, lowercase, and numbers.';
  }
  if (lower.includes('expired') && (lower.includes('token') || lower.includes('link') || lower.includes('otp'))) {
    return 'This link or invitation has expired. Please request a new one.';
  }
  if (lower.includes('invalid invitation')) {
    return 'This invitation link is invalid or no longer active.';
  }
  if (lower.includes('different email address')) {
    return 'This invitation was issued to a different email address. Sign in with the invited email to accept.';
  }
  if (lower.includes('rate limit') || lower.includes('too many requests') || lower.includes('429')) {
    return 'Too many attempts. Please wait a moment before trying again.';
  }
  if (lower.includes('failed to fetch') || lower.includes('networkerror') || lower.includes('network')) {
    return 'Network error: unable to reach BILDIT servers. Check your connection and try again.';
  }
  if (lower.includes('jwt expired') || lower.includes('session') && lower.includes('expired')) {
    return 'Your session has expired. Please sign in again.';
  }
  if (lower.includes('row-level security') || lower.includes('insufficient permissions') || lower.includes('permission denied')) {
    return 'Unauthorized: you do not have permission to perform this action in this workspace.';
  }

  return raw || fallback;
}

export function validatePasswordStrength(password) {
  if (!password || password.length < 8) {
    return 'Password must be at least 8 characters long.';
  }
  if (!/[A-Z]/.test(password) || !/[a-z]/.test(password) || !/[0-9]/.test(password)) {
    return 'Password must include uppercase, lowercase, and at least one number.';
  }
  return '';
}

const ALLOWED_IMAGE_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp']);
const MAX_UPLOAD_BYTES = 2 * 1024 * 1024; // 2 MB

export function validateImageUpload(file) {
  if (!file) return 'Please choose an image file.';
  if (!ALLOWED_IMAGE_TYPES.has(file.type)) {
    return 'Only PNG, JPEG, and WebP images are permitted.';
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    return 'Image file size must be 2 MB or smaller.';
  }
  return '';
}
