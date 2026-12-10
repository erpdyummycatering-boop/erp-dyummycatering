"use client";
import Select from "react-select";

export interface OptionType {
  value: string | number;
  label: string;
  sublabel?: string;
  category?: string;
  color?: string;
  isBold?: boolean;
}

interface Props {
  options: OptionType[];
  value: string | number;
  onChange: (val: any) => void;
  placeholder?: string;
  className?: string;
  style?: React.CSSProperties;
  disabled?: boolean;
  menuPortalTarget?: HTMLElement | null;
  onCreateClick?: (typedText: string) => void;
}

export function SearchableSelect({ options, value, onChange, placeholder, className, style, disabled, menuPortalTarget, onCreateClick }: Props) {
  const selectedObj = options.find(o => String(o.value) === String(value)) || null;
  const portalTarget = menuPortalTarget ?? (typeof document !== "undefined" ? document.body : null);

  return (
    <div style={{ ...style, width: style?.width || '100%' }} className={className}>
      <Select
        isDisabled={disabled}
        options={options}
        value={selectedObj}
        onChange={(val: any) => onChange(val ? val.value : "")}
        placeholder={placeholder || "-- Pilih --"}
        isClearable
        menuPortalTarget={portalTarget}
        noOptionsMessage={({ inputValue }) => {
          if (onCreateClick && inputValue.trim()) {
            return (
              <div style={{ padding: "4px 8px", color: "#6b7280" }}>
                Tidak ditemukan.{" "}
                <button
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    onCreateClick(inputValue);
                  }}
                  style={{
                    color: "#5005A6",
                    fontWeight: 600,
                    textDecoration: "underline",
                    cursor: "pointer",
                    background: "none",
                    border: "none",
                    padding: 0,
                    font: "inherit",
                  }}
                >
                  + Tambah Kontak &ldquo;{inputValue}&rdquo;
                </button>
              </div>
            );
          }
          return "Tidak ditemukan";
        }}
        formatOptionLabel={(option: OptionType) => (
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", width: "100%" }}>
            <div style={{ minWidth: 0 }}>
              <div style={option.sublabel ? { fontWeight: 700, color: "#111827" } : undefined}>{option.label}</div>
              {option.sublabel && (
                <div style={{ fontSize: "11px", color: "#6b7280", lineHeight: 1.35, marginTop: "2px", whiteSpace: "normal" }}>
                  {option.sublabel}
                </div>
              )}
            </div>
            {option.category && (
              <span style={{
                background: "#f0e6fa",
                color: "#5005A6",
                padding: "2px 8px",
                borderRadius: "12px",
                fontSize: "10px",
                fontWeight: 600,
                marginLeft: "8px"
              }}>
                {option.category}
              </span>
            )}
          </div>
        )}
        styles={{
          control: (base) => ({
            ...base,
            borderRadius: '8px',
            borderColor: '#d1d5db',
            fontSize: '13px',
            minHeight: '34px',
            boxShadow: 'none',
            '&:hover': {
              borderColor: '#9ca3af'
            }
          }),
          menu: (base) => ({
            ...base,
            fontSize: '13px',
            zIndex: 999999
          }),
          menuPortal: base => ({ ...base, zIndex: 999999 }),
          option: (base, { data }) => ({
            ...base,
            color: data.color || base.color,
            fontWeight: data.isBold ? 'bold' : base.fontWeight,
            cursor: 'pointer'
          }),
          singleValue: (base, { data }) => ({
            ...base,
            color: data.color || base.color,
            fontWeight: data.isBold ? 'bold' : base.fontWeight,
          })
        }}
      />
    </div>
  );
}
