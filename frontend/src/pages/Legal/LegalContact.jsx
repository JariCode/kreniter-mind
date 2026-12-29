import { LEGAL_CONTACT_EMAIL } from './legal'

// Who to contact, inside a sentence
function LegalContact() {
  if (!LEGAL_CONTACT_EMAIL) {
    return 'the developer through jaricode.fi'
  }

  return (
    <a href={`mailto:${LEGAL_CONTACT_EMAIL}`}>{LEGAL_CONTACT_EMAIL}</a>
  )
}

export default LegalContact
