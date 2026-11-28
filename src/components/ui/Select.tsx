import React, { useId } from 'react';

interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  error?: string;
  helperText?: string;
}

export const Select = React.forwardRef<HTMLSelectElement, SelectProps>(
  ({ label, error, helperText, className = '', id, children, ...props }, ref) => {
    const generatedId = useId();
    const selectId = id || generatedId;

    return (
      <div className="w-full">
        {label && (
          <label htmlFor={selectId} className="block text-[14px] font-medium text-brand-text mb-1.5">
            {label}
            {props.required && <span className="text-red-600 ml-0.5">*</span>}
          </label>
        )}
        <select
          ref={ref}
          id={selectId}
          aria-invalid={Boolean(error)}
          className={`w-full min-h-[42px] px-3.5 py-2 text-[15px] rounded-lg border bg-white text-brand-text transition-colors focus:outline-none ${
            error
              ? 'border-red-500 focus:border-red-600'
              : 'border-brand-line focus:border-brand-navy'
          } ${className}`}
          {...props}
        >
          {children}
        </select>
        {error && <p className="mt-1 text-[13px] text-red-600 font-medium">{error}</p>}
        {!error && helperText && <p className="mt-1 text-[13px] text-brand-muted">{helperText}</p>}
      </div>
    );
  },
);

Select.displayName = 'Select';
