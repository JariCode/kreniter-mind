import './ClerkLoading.css'

// Shown until Clerk has loaded one of its components
function ClerkLoading() {
  return (
    <div className="clerk-loading" role="status">
      <span className="clerk-loading-spinner" aria-hidden="true" />
      Loading…
    </div>
  )
}

export default ClerkLoading
