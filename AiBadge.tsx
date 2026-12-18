import {Loader2, ShieldAlert} from 'lucide-react';
import type {Language} from '../lib/types';

interface AiBadgeProps {
  lang: Language;
  isLoading?: boolean;
  isAiGenerated?: boolean;
  usedFallback?: boolean;
}

export function AiBadge({
  lang,
  isLoading = false,
  isAiGenerated = false,
  usedFallback = false,
}: AiBadgeProps) {
  if (isLoading) {
    return (
      <span
        role="status"
        className="inline-flex items-center gap-1.5 text-xs font-bold text-[#A83E1D]"
      >
        <Loader2 className="w-3.5 h-3.5 animate-spin" />
        {lang === 'hi' ? 'AI मदद कर रहा है...' : 'AI is helping...'}
      </span>
    );
  }

  if (isAiGenerated) {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#5C4738]">
        <ShieldAlert className="w-3.5 h-3.5 text-[#C4512C]" />
        {lang === 'hi'
          ? 'AI-सहायता प्राप्त, डॉक्टर नहीं'
          : 'AI-assisted, not a doctor'}
      </span>
    );
  }

  if (usedFallback) {
    return (
      <span className="text-xs font-medium text-[#5C4738]">
        {lang === 'hi'
          ? 'नियम-आधारित सुरक्षित मार्गदर्शन'
          : 'Verified rule-engine guidance'}
      </span>
    );
  }

  return null;
}
