import { useMemo } from 'react'
import { legalPageUrl } from './components/Legal/legal'
import { useTheme } from './utils/theme'

// Clerk calculates shades from its variables, so it needs the color values
// themselves. The elements below are plain CSS and can use the tokens.
function readToken(name) {
  return window
    .getComputedStyle(document.documentElement)
    .getPropertyValue(`--color-${name}`)
    .trim()
}

// With the origin, so Clerk always treats these as links out of its forms
function legalPageAddress(page) {
  return window.location.origin + legalPageUrl(page)
}

function createClerkAppearance() {
  return {
    variables: {
      colorPrimary: readToken('accent'),
      colorBackground: readToken('dialog'),
      colorInputBackground: readToken('input-deep'),
      colorInputForeground: readToken('heading'),
      colorForeground: readToken('heading'),
      colorMutedForeground: readToken('subtle'),
      colorBorder: readToken('border-nav'),
      colorDanger: readToken('danger-clerk'),
      colorModalBackdrop: `rgba(${readToken('backdrop-rgb')}, 0.82)`,
      borderRadius: '10px',
    },

    options: {
      privacyPageUrl: legalPageAddress('privacy'),
      termsPageUrl: legalPageAddress('terms'),
    },

    elements: {
      modalBackdrop: {
        backgroundColor: 'rgba(var(--color-backdrop-rgb), 0.82)',
        backdropFilter: 'blur(6px)',
      },

      card: {
        backgroundColor: 'var(--color-dialog)',
        border: 'none',
        borderRadius: '10px',
        boxShadow: 'none',
      },

      cardBox: {
        backgroundColor: 'var(--color-dialog)',
        border: '1px solid rgba(var(--color-accent-rgb), calc(0.38 * var(--accent-strength)))',
        borderRadius: '10px',
        boxShadow:
          '0 0 0 1px rgba(var(--color-accent-rgb), calc(0.14 * var(--accent-strength))), 0 0 24px rgba(var(--color-accent-rgb), calc(0.16 * var(--accent-strength))), 0 10px 30px rgba(var(--color-shadow-rgb), 0.18)',
      },

      footer: {
        backgroundColor: 'var(--color-dialog)',
        borderTop: '1px solid var(--color-border-nav)',
      },

      headerTitle: {
        color: 'var(--color-heading)',
      },

      headerSubtitle: {
        color: 'var(--color-subtle)',
      },

      formFieldLabel: {
        color: 'var(--color-text-dim)',
      },

      formFieldInput: {
        backgroundColor: 'var(--color-input-deep)',
        borderColor: 'var(--color-border-control)',
        color: 'var(--color-heading)',
      },

      formFieldInputShowPasswordButton: {
        color: 'var(--color-subtle)',
      },

      formButtonPrimary: {
        backgroundColor: 'var(--color-accent-fill)',
        color: 'var(--color-on-accent)',
        boxShadow:
          '0 0 0 1px rgba(var(--color-accent-rgb), calc(0.14 * var(--accent-strength))), 0 0 18px rgba(var(--color-accent-rgb), calc(0.18 * var(--accent-strength)))',
      },

      formButtonPrimaryHover: {
        backgroundColor: 'var(--color-accent-fill-hover)',
        boxShadow:
          '0 0 0 1px rgba(var(--color-accent-rgb), calc(0.22 * var(--accent-strength))), 0 0 24px rgba(var(--color-accent-rgb), calc(0.30 * var(--accent-strength)))',
      },

      socialButtonsBlockButton: {
        backgroundColor: 'var(--color-menu-item)',
        border: '1px solid var(--color-border-control)',
        color: 'var(--color-heading)',
        boxShadow: '0 0 0 1px rgba(var(--color-overlay-rgb), 0.02)',
      },

      socialButtonsBlockButtonText: {
        color: 'var(--color-heading)',
      },

      socialButtonsBlockButtonHover: {
        backgroundColor: 'var(--color-menu-hover)',
        borderColor: 'rgba(var(--color-accent-rgb), calc(0.55 * var(--accent-strength)))',
        boxShadow:
          '0 0 0 1px rgba(var(--color-accent-rgb), calc(0.12 * var(--accent-strength))), 0 0 18px rgba(var(--color-accent-rgb), calc(0.14 * var(--accent-strength)))',
      },

      footerActionLink: {
        color: 'var(--color-accent)',
      },

      footerActionText: {
        color: 'var(--color-subtle)',
      },

      identityPreviewText: {
        color: 'var(--color-heading)',
      },

      identityPreviewEditButton: {
        color: 'var(--color-accent)',
      },

      navbar: {
        backgroundColor: 'var(--color-dialog)',
        borderRight: '1px solid var(--color-border-nav)',
      },

      navbarButton: {
        color: 'var(--color-text-dim)',
      },

      navbarButtonActive: {
        color: 'var(--color-heading)',
        backgroundColor: 'rgba(var(--color-accent-rgb), calc(0.10 * var(--accent-strength)))',
      },

      profileSectionPrimaryButton: {
        color: 'var(--color-accent)',
      },

      profileSectionContent: {
        color: 'var(--color-heading)',
      },

      profileSectionTitle: {
        color: 'var(--color-heading)',
      },

      menuButton: {
        color: 'var(--color-text-dim)',
      },

      menuButtonHover: {
        backgroundColor: 'var(--color-menu-hover)',
        color: 'var(--color-heading)',
      },
    },
  }
}

// The profile view inside the Account page: no card of its own, but the
// background, borders and text sizes of the app's panels
function createAccountAppearance() {
  const base = createClerkAppearance()

  return {
    ...base,

    variables: {
      ...base.variables,
      colorBackground: readToken('surface'),
      colorForeground: readToken('text'),
      colorMutedForeground: readToken('text-soft'),
      colorBorder: readToken('border'),
      colorDanger: readToken('danger-text'),
      fontFamily: 'inherit',
      fontSize: '13px',
    },

    elements: {
      ...base.elements,

      rootBox: {
        width: '100%',
      },

      cardBox: {
        width: '100%',
        maxWidth: '100%',
        height: 'auto',
        minHeight: '400px',
        backgroundColor: 'transparent',
        border: 'none',
        borderRadius: 0,
        boxShadow: 'none',
      },

      navbar: {
        marginInlineEnd: 0,
        paddingInlineStart: 0,
        background: 'var(--color-surface)',
        borderRight: '1px solid var(--color-border)',
        // Clerk's own title and description; the page has its own. They have
        // no element name, but are the only heading in the menu.
        '& div:has(> h1)': {
          display: 'none',
        },
        '@media (min-width: 769px)': {
          paddingBlockStart: 0,
        },
        // Room for the page next to it while the app's sidebar is visible
        '@media (min-width: 769px) and (max-width: 1100px)': {
          flex: '0 0 160px',
          width: '160px',
        },
      },

      navbarMobileMenuRow: {
        background: 'var(--color-surface)',
      },

      scrollBox: {
        backgroundColor: 'transparent',
        border: 'none',
        borderRadius: 0,
        boxShadow: 'none',
      },

      pageScrollBox: {
        padding: '0 0 0 24px',
        scrollbarGutter: 'auto',
        '@media (max-width: 768px)': {
          padding: '16px 0 0',
        },
      },

      headerTitle: {
        color: 'var(--color-text)',
        fontSize: '15px',
      },

      footer: {
        background: 'transparent',
        borderTop: '1px solid var(--color-border)',
      },
    },
  }
}

// Clerk's components in the colors of the current theme
export function useClerkAppearance() {
  const theme = useTheme()

  // The token values read above depend on the theme
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => createClerkAppearance(), [theme])
}

export function useAccountAppearance() {
  const theme = useTheme()

  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => createAccountAppearance(), [theme])
}
