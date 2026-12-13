# Supported Sites

## Current Support

### Teletalk (Government Job Portal)
- **Domains**: `teletalk.gov.bd`, `www.teletalk.gov.bd`
- **Adapter**: `TeletalkAdapter` in `src/autofill/adapters/teletalk/teletalk.adapter.ts`
- **Capabilities**:
  - Repeated sections (education, experience)
  - Dependent dropdowns
  - Custom date picker support
  - Bangla/English bilingual label mapping
  - Field injection via domId, name, or aria-label

## Adapter Details

### TeletalkAdapter
- **Version**: 1.0.0
- **Support Status**: supported
- **Declared Domains**: teletalk.gov.bd, www.teletalk.gov.bd
- **Enhancement**: `enhanceMatchCandidate` provides bilingual alias mapping
  - Education aliases: exam→exam_type, result→pass_result, organization→institution_name, from→education_start_date, to→education_end_date
  - Personal aliases: fullName→full_name, dateOfBirth→date_of_birth, email→email_address, phone→mobile_number
  - Experience aliases: company→employer_name, responsibilities→key_responsibilities
- **Injection**: `injectFillValue` supports domId, name, and aria-label-based field discovery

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