# Supported Sites

## Current Support

### Teletalk (Government Job Portal)
- **Domains**: `teletalk.gov.bd`, `www.teletalk.gov.bd`, `teletalk.com.bd`
- **Adapter**: `TeletalkAdapter` in `src/autofill/adapters/teletalk/teletalk.adapter.ts`
- **Capabilities**:
  - Repeated sections (education, experience)
  - Dependent dropdowns
  - Custom date picker support (declared flag)
  - Exact Teletalk form-name mapping, including indexed `job[n][…]` rows
  - Yes/No gate selects for NID / birth registration / passport
  - GPA/CGPA result-type normalization
  - Field injection via domId, name, or aria-label

## Adapter Details

### TeletalkAdapter
- **Version**: 1.1.0
- **Support Status**: supported
- **Declared Domains**: teletalk.gov.bd, www.teletalk.gov.bd, teletalk.com.bd
- **Enhancement**: `enhanceMatchCandidate` resolves the descriptor's real Teletalk form name through `TELETALK_EXACT_FIELD_MAP` (`teletalk-mapping.ts`) and `TELETALK_SELECT_GATES`, and maps it directly to a canonical field with confidence ≥ 0.98. `normalizeFillValue` maps GPA/CGPA to the scale offered by the result-type select.
- **Injection**: `injectFillValue` supports domId, name, and aria-label-based field discovery. Note: the content-script writer does not currently call `injectFillValue` (it writes `Confirmed` fill-plan entries itself), and the `customDatePicker` capability is a declared flag with no dedicated date-picker interaction code yet.

## Portal Form Patterns
Teletalk government job application forms typically include fields for:
- Personal information (full name, date of birth, NID number, contact details)
- Educational background (examination results, institutions, years)
- Work experience (employer names, positions, responsibilities)
- Additional documents (certificates, transcripts)

## Adding New Site Adapters
New Bangladesh portal adapters follow this pattern:
1. Identify the target portal's domain and form field names
2. Create a new adapter class implementing the `BaseAdapter` interface
3. Declare supported domains and capabilities
4. Implement `enhanceMatchCandidate` for field canonical mapping
5. Implement `injectFillValue` for DOM field injection
6. Register the adapter in `src/autofill/adapters/registry.ts`
7. Document in SUPPORTED-SITES.md

## Unsupported Sites
- Portals not explicitly listed in SUPPORTED-SITES.md
- Forms using CAPTCHA or OTP verification (not supported by design)
- Forms requiring file upload (not currently supported)

## Testing
- Adapters are verified via unit tests in the matching flow
- E2E Playwright tests confirm adapter functionality in browser context
- Known limitations are documented per adapter