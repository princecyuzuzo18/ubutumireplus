import React, { useId } from 'react';

interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  helperText?: string;
  leftIcon?: React.ReactNode;
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ label, error, helperText, leftIcon, className = '', id, ...props }, ref) => {
    const generatedId = useId();
    const inputId = id || generatedId;

    return (
      <div className="w-full">
        {label && (
          <label htmlFor={inputId} className="block text-[14px] font-medium text-brand-text mb-1.5">
            {label}
            {props.required && <span className="text-red-600 ml-0.5">*</span>}
          </label>
        )}
        <div className="relative">
          {leftIcon && (
            <div className="absolute left-3.5 top-1/2 -translate-y-1/2 text-brand-muted pointer-events-none">
              {leftIcon}
            </div>
          )}
          <input
            ref={ref}
            id={inputId}
            aria-invalid={Boolean(error)}
            aria-describedby={error ? `${inputId}-error` : undefined}
            className={`w-full min-h-[42px] ${
              leftIcon ? 'pl-10 pr-3.5' : 'px-3.5'
            } py-2 text-[15px] rounded-lg border bg-white text-brand-text placeholder:text-brand-muted/70 transition-colors focus:outline-none ${
              error
                ? 'border-red-500 focus:border-red-600'
                : 'border-brand-line focus:border-brand-navy'
            } ${className}`}
            {...props}
          />
        </div>
        {error && <p id={`${inputId}-error`} className="mt-1 text-[13px] text-red-600 font-medium">{error}</p>}
        {!error && helperText && <p className="mt-1 text-[13px] text-brand-muted">{helperText}</p>}
      </div>
    );
  },
);

Input.displayName = 'Input';
