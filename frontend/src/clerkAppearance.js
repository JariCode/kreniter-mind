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

const link = {
  color: 'var(--color-accent)',
  '&:hover': {
    color: 'var(--color-link-hover)',
  },
}

const checkbox = {
  border: '1px solid var(--color-border-control)',
  '&:not(:checked)': {
    backgroundColor: 'var(--color-input-deep)',
  },
  '&:checked': {
    backgroundColor: 'var(--color-accent-fill)',
    borderColor: 'var(--color-accent-fill)',
  },
}

// Google and the other ways to sign in
const choiceButton = {
  backgroundColor: 'var(--color-menu-item)',
  border: '1px solid var(--color-border-control)',
  color: 'var(--color-heading)',
  boxShadow: '0 0 0 1px rgba(var(--color-overlay-rgb), 0.02)',
  '&:hover': {
    backgroundColor: 'var(--color-menu-hover)',
    borderColor: 'rgba(var(--color-accent-rgb), calc(0.55 * var(--accent-strength)))',
    boxShadow:
      '0 0 0 1px rgba(var(--color-accent-rgb), calc(0.12 * var(--accent-strength))), 0 0 18px rgba(var(--color-accent-rgb), calc(0.14 * var(--accent-strength)))',
  },
}

const iconBox = {
  backgroundColor: 'var(--color-menu-item)',
  color: 'var(--color-text-dim)',
}

const popup = {
  backgroundColor: 'var(--color-dialog)',
  border: '1px solid var(--color-border-nav)',
}

function createClerkAppearance() {
  return {
    // The bot check follows the operating system by default
    captcha: {
      theme: document.documentElement.dataset.themeMode === 'light'
        ? 'light'
        : 'dark',
    },

    variables: {
      colorPrimary: readToken('accent'),
      colorBackground: readToken('dialog'),
      colorPrimaryForeground: readToken('on-accent'),
      colorInput: readToken('input-deep'),
      colorInputForeground: readToken('heading'),
      colorForeground: readToken('heading'),
      colorMutedForeground: readToken('subtle'),
      colorBorder: readToken('border-nav'),
      colorDanger: readToken('danger-clerk'),
      colorSuccess: readToken('success'),
      colorWarning: readToken('warning'),
      // Clerk draws dividers, hovered rows and quiet buttons with shades of
      // the neutral color, which is black by default
      colorNeutral: readToken('heading'),
      colorMuted: readToken('menu-item'),
      colorRing: readToken('accent'),
      colorShadow: `rgb(${readToken('shadow-rgb')})`,
      colorShimmer: `rgba(${readToken('overlay-rgb')}, 0.2)`,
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

      // Also over the gradient Clerk draws there
      footer: {
        background: 'var(--color-dialog)',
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
        '&::placeholder': {
          color: 'var(--color-placeholder)',
        },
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

      socialButtonsBlockButton: choiceButton,
      socialButtonsBlockButtonText: { color: 'var(--color-heading)' },
      socialButtonsIconButton: choiceButton,

      // The other ways to sign in, e.g. after a forgotten password
      alternativeMethodsBlockButton: choiceButton,
      alternativeMethodsBlockButtonText: { color: 'var(--color-heading)' },
      alternativeMethodsBlockButtonArrow: { color: 'var(--color-text-dim)' },

      dividerLine: { backgroundColor: 'var(--color-border-nav)' },
      dividerText: { color: 'var(--color-subtle)' },

      headerBackLink: link,
      backLink: link,
      formFieldAction: link,
      formResendCodeLink: link,
      formButtonReset: { color: 'var(--color-text-dim)' },
      modalCloseButton: { color: 'var(--color-text-dim)' },

      // Accepting the Terms of Service and the Privacy Policy
      formFieldCheckboxInput: checkbox,
      checkbox,
      formFieldCheckboxLabel: {
        color: 'var(--color-text-dim)',
        '& a': link,
      },
      formFieldRadioLabelTitle: { color: 'var(--color-heading)' },
      formFieldRadioLabelDescription: { color: 'var(--color-subtle)' },

      formFieldHintText: { color: 'var(--color-subtle)' },
      formFieldInfoText: { color: 'var(--color-subtle)' },
      formFieldErrorText: { color: 'var(--color-danger-text)' },
      formFieldWarningText: { color: 'var(--color-warning)' },
      formFieldSuccessText: { color: 'var(--color-success)' },
      otpCodeFieldErrorText: { color: 'var(--color-danger-text)' },
      otpCodeFieldSuccessText: { color: 'var(--color-success)' },

      alert: {
        backgroundColor: 'var(--color-dialog)',
        border: '1px solid var(--color-border-control)',
      },
      alert__danger: {
        backgroundColor: 'rgba(var(--color-danger-rgb), 0.08)',
        borderColor: 'rgba(var(--color-danger-rgb), 0.45)',
        '& p, & h3, & span': { color: 'var(--color-danger-text)' },
      },
      alert__warning: {
        backgroundColor: 'rgba(var(--color-warning-rgb), 0.08)',
        borderColor: 'rgba(var(--color-warning-rgb), 0.45)',
        '& p, & h3, & span': { color: 'var(--color-warning)' },
      },

      spinner: { color: 'var(--color-accent)' },

      // "Restricted access" and the other views that stop the form
      actionBlockedIconBox: iconBox,
      actionBlockedIcon: { color: 'var(--color-text-dim)' },
      actionBlockedLink: link,
      verificationLinkStatusBox: iconBox,
      verificationLinkStatusText: { color: 'var(--color-heading)' },
      invitationsSentIconBox: iconBox,

      identityPreview: {
        backgroundColor: 'var(--color-menu-item)',
        borderColor: 'var(--color-border-control)',
      },

      phoneInputBox: {
        backgroundColor: 'var(--color-input-deep)',
        borderColor: 'var(--color-border-control)',
      },

      // Lists that open on top of a form, e.g. the country of a phone number
      selectButton: { color: 'var(--color-heading)' },
      selectButtonIcon: { color: 'var(--color-text-dim)' },
      selectSearchInput: {
        backgroundColor: 'var(--color-input-deep)',
        color: 'var(--color-heading)',
      },
      selectOptionsContainer: popup,
      selectOption: {
        color: 'var(--color-heading)',
        '&:hover, &[data-focused="true"]': {
          backgroundColor: 'var(--color-menu-hover)',
        },
      },
      popoverBox: popup,
      menuList: popup,
      menuItem: {
        color: 'var(--color-heading)',
        '&:hover, &:focus, &[data-focus]': {
          backgroundColor: 'var(--color-menu-hover)',
        },
      },
      tooltipContent: {
        ...popup,
        color: 'var(--color-heading)',
      },
      tooltipText: { color: 'var(--color-heading)' },

      // The forms inside the profile view, e.g. deleting the account
      actionCard: {
        backgroundColor: 'var(--color-surface-light)',
        border: '1px solid var(--color-border-control)',
      },
      formHeaderTitle: { color: 'var(--color-heading)' },
      formHeaderSubtitle: { color: 'var(--color-text-dim)' },
      userPreviewMainIdentifier: { color: 'var(--color-heading)' },
      userPreviewSecondaryIdentifier: { color: 'var(--color-text-dim)' },
      navbarMobileMenuButton: { color: 'var(--color-text-dim)' },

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
