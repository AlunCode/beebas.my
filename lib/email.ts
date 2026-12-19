import { Resend } from 'resend'

// Lazy singleton — avoids "Missing API key" error at build time when env var is unset
let _resend: Resend | null = null
export function getResend() {
  if (!_resend) _resend = new Resend(process.env.RESEND_API_KEY)
  return _resend
}

export interface DigestEmailData {
  to: string
  month: string          // e.g. "May 2026"
  debtFreeDate: string   // e.g. "March 2028"
  debtFreeMonths: number
  totalBalance: number
  totalInterestPaid: number
  interestSavedVsMinimum: number
  strategy: string
  debts: { name: string; balance: number; interestRate: number }[]
  unsubscribeUrl: string
}

function fmt(n: number) {
  return `RM ${n.toLocaleString('en-MY', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`
}

export function buildPaymentConfirmationHtml(data: {
  email: string
  amount: number
  planName: string
  planType: 'subscription' | 'lifetime'
  nextBillingDate?: string
}): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>Payment Confirmation — Beebas</title>
</head>
<body style="margin:0;padding:0;background:#f3f4f6;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#f3f4f6;padding:32px 16px;">
    <tr><td align="center">
      <table width="560" cellpadding="0" cellspacing="0" style="max-width:560px;width:100%;">
        <tr>
          <td style="background:#1C1C1C;border-radius:16px 16px 0 0;padding:24px 32px;">
            <div style="display:inline-flex;align-items:center;gap:8px;">
              <span style="font-size:20px;">🐝</span>
              <span style="color:#FFD000;font-weight:800;font-size:20px;letter-spacing:-0.5px;">Beebas</span>
            </div>
            <p style="color:rgba(255,255,255,0.4);font-size:12px;margin:6px 0 0 0;text-transform:uppercase;letter-spacing:0.08em;">Payment Confirmation</p>
          </td>
        </tr>
        <tr>
          <td style="background:#fff;padding:32px;border-radius:0 0 16px 16px;">
            <h1 style="font-size:22px;font-weight:800;color:#1C1C1C;margin:0 0 6px 0;letter-spacing:-0.5px;">
              Payment received!
            </h1>
            <p style="color:#888;font-size:14px;margin:0 0 28px 0;line-height:1.5;">
              ${data.planType === 'lifetime'
                ? `You've purchased <strong style="color:#1C1C1C;">${data.planName}</strong>. Enjoy lifetime access!`
                : `Thanks for upgrading to <strong style="color:#1C1C1C;">${data.planName}</strong>. Your account is now active.`
              }
            </p>
            <table width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:28px;">
              <tr>
                <td style="background:#f9fafb;border:1px solid #e5e7eb;border-radius:12px;padding:18px 20px;">
                  <p style="font-size:11px;color:#888;text-transform:uppercase;letter-spacing:0.08em;margin:0 0 6px 0;">Amount paid</p>
                  <p style="font-size:24px;font-weight:800;color:#1C1C1C;margin:0;letter-spacing:-0.5px;">RM ${data.amount.toLocaleString('en-MY', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
                </td>
              </tr>
            </table>
            ${data.planType === 'subscription' && data.nextBillingDate ? `
            <p style="color:#888;font-size:14px;margin:0 0 6px 0;line-height:1.5;">
              Next billing date: <strong style="color:#1C1C1C;">${data.nextBillingDate}</strong>
            </p>
            ` : ''}
            <div style="text-align:center;margin:32px 0 8px 0;">
              <a href="https://beebas.my/dashboard"
                 style="display:inline-block;background:#FFD000;color:#1C1C1C;font-weight:800;font-size:15px;padding:14px 36px;border-radius:12px;text-decoration:none;letter-spacing:-0.3px;">
                Go to dashboard →
              </a>
            </div>
            <p style="color:#ccc;font-size:12px;text-align:center;margin:28px 0 0 0;line-height:1.6;">
              Beebas · <a href="https://beebas.my" style="color:#ccc;text-decoration:none;">beebas.my</a><br>
              Questions? Reply to this email or contact <a href="mailto:adminbeebas@gmail.com" style="color:#bbb;">adminbeebas@gmail.com</a>
            </p>
          </td>
        </tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`
}

export function buildDigestHtml(d: DigestEmailData): string {
  const debtRows = d.debts.map(debt => `
    <tr>
      <td style="padding:10px 0;border-bottom:1px solid #f3f4f6;font-size:14px;color:#1C1C1C;font-weight:600;">${debt.name}</td>
      <td style="padding:10px 0;border-bottom:1px solid #f3f4f6;font-size:14px;color:#1C1C1C;font-weight:600;text-align:right;">${fmt(debt.balance)}</td>
      <td style="padding:10px 0;border-bottom:1px solid #f3f4f6;font-size:13px;color:#999;text-align:right;padding-left:12px;">${debt.interestRate}% p.a.</td>
    </tr>
  `).join('')

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>Your Beebas Monthly Update — ${d.month}</title>
</head>
<body style="margin:0;padding:0;background:#f3f4f6;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#f3f4f6;padding:32px 16px;">
    <tr><td align="center">
      <table width="560" cellpadding="0" cellspacing="0" style="max-width:560px;width:100%;">

        <!-- Header -->
        <tr>
          <td style="background:#1C1C1C;border-radius:16px 16px 0 0;padding:24px 32px;">
            <div style="display:inline-flex;align-items:center;gap:8px;">
              <span style="font-size:20px;">🐝</span>
              <span style="color:#FFD000;font-weight:800;font-size:20px;letter-spacing:-0.5px;">Beebas</span>
            </div>
            <p style="color:rgba(255,255,255,0.4);font-size:12px;margin:6px 0 0 0;text-transform:uppercase;letter-spacing:0.08em;">Monthly Progress · ${d.month}</p>
          </td>
        </tr>

        <!-- Body -->
        <tr>
          <td style="background:#fff;padding:32px;border-radius:0 0 16px 16px;">
            <h1 style="font-size:22px;font-weight:800;color:#1C1C1C;margin:0 0 6px 0;letter-spacing:-0.5px;">
              Here's your ${d.month} update
            </h1>
            <p style="color:#888;font-size:14px;margin:0 0 28px 0;line-height:1.5;">
              You're on the <strong style="color:#1C1C1C;text-transform:capitalize;">${d.strategy}</strong> plan. Keep going — every cent counts.
            </p>

            <!-- Key stats -->
            <table width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:28px;">
              <tr>
                <td style="background:#1C1C1C;border-radius:12px;padding:18px 20px;text-align:center;" width="48%">
                  <p style="font-size:11px;color:rgba(255,215,0,0.6);text-transform:uppercase;letter-spacing:0.08em;margin:0 0 6px 0;">Debt-free date</p>
                  <p style="font-size:19px;font-weight:800;color:#FFD000;margin:0;letter-spacing:-0.5px;">${d.debtFreeDate}</p>
                  <p style="font-size:12px;color:rgba(255,255,255,0.3);margin:4px 0 0 0;">${d.debtFreeMonths} months away</p>
                </td>
                <td width="4%"></td>
                <td style="background:#f9fafb;border:1px solid #e5e7eb;border-radius:12px;padding:18px 20px;text-align:center;" width="48%">
                  <p style="font-size:11px;color:#999;text-transform:uppercase;letter-spacing:0.08em;margin:0 0 6px 0;">Total remaining</p>
                  <p style="font-size:19px;font-weight:800;color:#1C1C1C;margin:0;letter-spacing:-0.5px;">${fmt(d.totalBalance)}</p>
                  <p style="font-size:12px;color:#bbb;margin:4px 0 0 0;">${fmt(d.interestSavedVsMinimum)} saved in interest</p>
                </td>
              </tr>
            </table>

            <!-- Debt breakdown -->
            <h2 style="font-size:11px;font-weight:700;color:#888;text-transform:uppercase;letter-spacing:0.08em;margin:0 0 12px 0;">Your debts</h2>
            <table width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:28px;">
              ${debtRows}
            </table>

            <!-- CTA -->
            <div style="text-align:center;margin:32px 0 8px 0;">
              <a href="https://beebas.my/dashboard"
                 style="display:inline-block;background:#FFD000;color:#1C1C1C;font-weight:800;font-size:15px;padding:14px 36px;border-radius:12px;text-decoration:none;letter-spacing:-0.3px;">
                View your full plan →
              </a>
            </div>

            <!-- Footer -->
            <p style="color:#ccc;font-size:12px;text-align:center;margin:28px 0 0 0;line-height:1.6;">
              Beebas · <a href="https://beebas.my" style="color:#ccc;text-decoration:none;">beebas.my</a><br>
              You're receiving this because you're on a Pro plan.<br>
              <a href="${d.unsubscribeUrl}" style="color:#bbb;">Unsubscribe from monthly digests</a>
            </p>
          </td>
        </tr>

      </table>
    </td></tr>
  </table>
</body>
</html>`
}
export interface WelcomeEmailData {
  to: string
  planName: string
  trialEndDate: string   // e.g. "20 Dec 2026"
  trialDays: number
}

export interface TrialEndingEmailData {
  to: string
  planName: string
  trialEndDate: string   // e.g. "20 Dec 2026"
  daysLeft: number
  billingPortalUrl: string
}

export function buildWelcomeHtml(data: WelcomeEmailData): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>Welcome to Beebas Pro — ${data.planName}</title>
</head>
<body style="margin:0;padding:0;background:#f3f4f6;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#f3f4f6;padding:32px 16px;">
    <tr><td align="center">
      <table width="560" cellpadding="0" cellspacing="0" style="max-width:560px;width:100%;">
        <tr>
          <td style="background:#1C1C1C;border-radius:16px 16px 0 0;padding:24px 32px;">
            <div style="display:inline-flex;align-items:center;gap:8px;">
              <span style="font-size:20px;">🐝</span>
              <span style="color:#FFD000;font-weight:800;font-size:20px;letter-spacing:-0.5px;">Beebas</span>
            </div>
            <p style="color:rgba(255,255,255,0.4);font-size:12px;margin:6px 0 0 0;text-transform:uppercase;letter-spacing:0.08em;">Welcome to Pro</p>
          </td>
        </tr>
        <tr>
          <td style="background:#fff;padding:32px;border-radius:0 0 16px 16px;">
            <h1 style="font-size:22px;font-weight:800;color:#1C1C1C;margin:0 0 6px 0;letter-spacing:-0.5px;">
              Welcome to Beebas Pro!
            </h1>
            <p style="color:#888;font-size:14px;margin:0 0 28px 0;line-height:1.5;">
              Your ${data.planName} trial is active. You have <strong style="color:#1C1C1C;">${data.trialDays} days</strong> of Pro access to explore unlimited debts, couple mode, PDF exports, and the monthly digest.
            </p>
            <table width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:28px;">
              <tr>
                <td style="background:#f9fafb;border:1px solid #e5e7eb;border-radius:12px;padding:18px 20px;">
                  <p style="font-size:11px;color:#888;text-transform:uppercase;letter-spacing:0.08em;margin:0 0 6px 0;">Trial ends</p>
                  <p style="font-size:20px;font-weight:800;color:#1C1C1C;margin:0;letter-spacing:-0.5px;">${data.trialEndDate}</p>
                </td>
              </tr>
            </table>
            <div style="text-align:center;margin:32px 0 8px 0;">
              <a href="https://beebas.my/dashboard"
                 style="display:inline-block;background:#FFD000;color:#1C1C1C;font-weight:800;font-size:15px;padding:14px 36px;border-radius:12px;text-decoration:none;letter-spacing:-0.3px;">
                Go to dashboard →
              </a>
            </div>
            <p style="color:#ccc;font-size:12px;text-align:center;margin:28px 0 0 0;line-height:1.6;">
              Beebas · <a href="https://beebas.my" style="color:#ccc;text-decoration:none;">beebas.my</a><br>
              Questions? Reply to this email or contact <a href="mailto:adminbeebas@gmail.com" style="color:#bbb;">adminbeebas@gmail.com</a>
            </p>
          </td>
        </tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`
}

export function buildTrialEndingHtml(data: TrialEndingEmailData): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>Your Beebas Pro trial ends in ${data.daysLeft} days</title>
</head>
<body style="margin:0;padding:0;background:#f3f4f6;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#f3f4f6;padding:32px 16px;">
    <tr><td align="center">
      <table width="560" cellpadding="0" cellspacing="0" style="max-width:560px;width:100%;">
        <tr>
          <td style="background:#1C1C1C;border-radius:16px 16px 0 0;padding:24px 32px;">
            <div style="display:inline-flex;align-items:center;gap:8px;">
              <span style="font-size:20px;">🐝</span>
              <span style="color:#FFD000;font-weight:800;font-size:20px;letter-spacing:-0.5px;">Beebas</span>
            </div>
            <p style="color:rgba(255,255,255,0.4);font-size:12px;margin:6px 0 0 0;text-transform:uppercase;letter-spacing:0.08em;">Trial ending soon</p>
          </td>
        </tr>
        <tr>
          <td style="background:#fff;padding:32px;border-radius:0 0 16px 16px;">
            <h1 style="font-size:22px;font-weight:800;color:#1C1C1C;margin:0 0 6px 0;letter-spacing:-0.5px;">
              Your Pro trial ends in ${data.daysLeft} days
            </h1>
            <p style="color:#888;font-size:14px;margin:0 0 28px 0;line-height:1.5;">
              Your ${data.planName} trial ends on <strong style="color:#1C1C1C;">${data.trialEndDate}</strong>. After that, your account will revert to the free plan unless you subscribe to Pro.
            </p>
            <table width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:28px;">
              <tr>
                <td style="background:#f9fafb;border:1px solid #e5e7eb;border-radius:12px;padding:18px 20px;">
                  <p style="font-size:11px;color:#888;text-transform:uppercase;letter-spacing:0.08em;margin:0 0 6px 0;">Trial ends</p>
                  <p style="font-size:20px;font-weight:800;color:#1C1C1C;margin:0;letter-spacing:-0.5px;">${data.trialEndDate}</p>
                </td>
              </tr>
            </table>
            <div style="text-align:center;margin:32px 0 8px 0;">
              <a href="${data.billingPortalUrl}"
                 style="display:inline-block;background:#FFD000;color:#1C1C1C;font-weight:800;font-size:15px;padding:14px 36px;border-radius:12px;text-decoration:none;letter-spacing:-0.3px;">
                Manage subscription →
              </a>
            </div>
            <p style="color:#ccc;font-size:12px;text-align:center;margin:28px 0 0 0;line-height:1.6;">
              Beebas · <a href="https://beebas.my" style="color:#ccc;text-decoration:none;">beebas.my</a><br>
              Questions? Reply to this email or contact <a href="mailto:adminbeebas@gmail.com" style="color:#bbb;">adminbeebas@gmail.com</a>
            </p>
          </td>
        </tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`
}

export function buildCoupleInviteHtml(data: {
  inviterEmail: string
  inviteUrl: string
}): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>You're invited to Couple Mode — Beebas</title>
</head>
<body style="margin:0;padding:0;background-color:#f4f4f4;">

<table width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#f4f4f4;">
  <tr>
    <td align="center" style="padding:24px 16px;">

      <!-- Main Container -->
      <table width="480" cellpadding="0" cellspacing="0" border="0" style="max-width:480px;width:100%;border-radius:16px;overflow:hidden;border:1px solid #e5e7eb;border-collapse:separate;">

        <!-- Header -->
        <tr>
          <td style="background-color:#1C1C1C;padding:40px 32px 32px;text-align:center;">
            <table width="100%" cellpadding="0" cellspacing="0" border="0">
              <tr>
                <td align="center" style="padding-bottom:12px;">
                  <table cellpadding="0" cellspacing="0" border="0">
                    <tr>
                      <td style="width:64px;height:64px;background-color:#FFD000;border-radius:50%;text-align:center;vertical-align:middle;font-size:30px;line-height:64px;">👫</td>
                    </tr>
                  </table>
                </td>
              </tr>
              <tr>
                <td align="center">
                  <p style="color:#FFD000;font-size:26px;font-weight:700;margin:0;letter-spacing:-0.5px;font-family:sans-serif;">Beebas</p>
                </td>
              </tr>
              <tr>
                <td align="center" style="padding-top:6px;">
                  <p style="color:rgba(255,255,255,0.4);font-size:12px;margin:0;text-transform:uppercase;letter-spacing:1px;font-family:sans-serif;">Debt-free is better together</p>
                </td>
              </tr>
            </table>
          </td>
        </tr>

        <!-- Body -->
        <tr>
          <td style="background-color:#ffffff;padding:32px;">
            <table width="100%" cellpadding="0" cellspacing="0" border="0">

              <!-- Badge -->
              <tr>
                <td style="padding-bottom:16px;">
                  <table cellpadding="0" cellspacing="0" border="0">
                    <tr>
                      <td style="background-color:#FFF8DC;border:1px solid #FFD000;border-radius:999px;padding:4px 12px;">
                        <table cellpadding="0" cellspacing="0" border="0">
                          <tr>
                            <td style="width:6px;height:6px;background-color:#FFD000;border-radius:50%;vertical-align:middle;"></td>
                            <td style="padding-left:6px;font-size:12px;font-weight:500;color:#8B6000;font-family:sans-serif;vertical-align:middle;">Couple Mode invite</td>
                          </tr>
                        </table>
                      </td>
                    </tr>
                  </table>
                </td>
              </tr>

              <!-- Heading -->
              <tr>
                <td style="padding-bottom:8px;">
                  <h2 style="font-size:22px;font-weight:700;color:#1C1C1C;margin:0;letter-spacing:-0.3px;font-family:sans-serif;">You've been invited to team up 🐝</h2>
                </td>
              </tr>

              <!-- Body text -->
              <tr>
                <td style="padding-bottom:28px;">
                  <p style="font-size:14px;color:#6b7280;margin:0;line-height:1.7;font-family:sans-serif;">
                    <strong style="color:#1C1C1C;">${data.inviterEmail}</strong> wants to share their Beebas debt plan with you.
                    Once linked, you'll both see and manage the same debts — tracking progress together, cheering each other on, and reaching your debt-free date faster.
                  </p>
                </td>
              </tr>
<!-- CTA Button -->
              <tr>
                <td style="padding-bottom:24px;">
                  <table width="100%" cellpadding="0" cellspacing="0" border="0">
                    <tr>
                      <td align="center" style="background-color:#FFD000;border-radius:10px;">
                        <a href="${data.inviteUrl}"
                           style="display:block;padding:15px 24px;text-decoration:none;color:#1C1C1C;font-size:16px;font-weight:700;font-family:sans-serif;letter-spacing:-0.2px;text-align:center;">
                          Accept invite &amp; join
                          <span style="display:block;font-size:11px;font-weight:400;opacity:0.6;margin-top:3px;">Takes under a minute</span>
                        </a>
                      </td>
                    </tr>
                  </table>
                </td>
              </tr>

              <!-- Divider -->
              <tr>
                <td style="padding-bottom:20px;">
                  <table width="100%" cellpadding="0" cellspacing="0" border="0">
                    <tr>
                      <td style="border-top:1px solid #f3f4f6;font-size:0;line-height:0;">&nbsp;</td>
                    </tr>
                  </table>
                </td>
              </tr>

              <!-- How it works -->
              <tr>
                <td style="padding-bottom:14px;">
                  <p style="font-size:12px;font-weight:600;color:#9ca3af;margin:0;text-transform:uppercase;letter-spacing:0.8px;font-family:sans-serif;">Here's what happens</p>
                </td>
              </tr>

              <!-- Step 1 -->
              <tr>
                <td style="padding-bottom:12px;">
                  <table width="100%" cellpadding="0" cellspacing="0" border="0">
                    <tr>
                      <td width="28" style="vertical-align:top;">
                        <table cellpadding="0" cellspacing="0" border="0">
                          <tr>
                            <td style="width:24px;height:24px;background-color:#FFD000;border-radius:50%;text-align:center;vertical-align:middle;font-size:11px;font-weight:700;color:#1C1C1C;line-height:24px;font-family:sans-serif;">1</td>
                          </tr>
                        </table>
                      </td>
                      <td style="padding-left:10px;vertical-align:middle;">
                        <p style="font-size:13px;color:#374151;margin:0;font-family:sans-serif;line-height:1.5;">Accept the invite (create a free account if you don't have one)</p>
                      </td>
                    </tr>
                  </table>
                </td>
              </tr>

              <!-- Step 2 -->
              <tr>
                <td style="padding-bottom:12px;">
                  <table width="100%" cellpadding="0" cellspacing="0" border="0">
                    <tr>
                      <td width="28" style="vertical-align:top;">
                        <table cellpadding="0" cellspacing="0" border="0">
                          <tr>
                            <td style="width:24px;height:24px;background-color:#FFD000;border-radius:50%;text-align:center;vertical-align:middle;font-size:11px;font-weight:700;color:#1C1C1C;line-height:24px;font-family:sans-serif;">2</td>
                          </tr>
                        </table>
                      </td>
                      <td style="padding-left:10px;vertical-align:middle;">
                        <p style="font-size:13px;color:#374151;margin:0;font-family:sans-serif;line-height:1.5;">Link accounts — you'll both see and manage one shared debt plan</p>
                      </td>
                    </tr>
                  </table>
                </td>
              </tr>

              <!-- Step 3 -->
              <tr>
                <td style="padding-bottom:28px;">
                  <table width="100%" cellpadding="0" cellspacing="0" border="0">
                    <tr>
                      <td width="28" style="vertical-align:top;">
                        <table cellpadding="0" cellspacing="0" border="0">
                          <tr>
                            <td style="width:24px;height:24px;background-color:#FFD000;border-radius:50%;text-align:center;vertical-align:middle;font-size:11px;font-weight:700;color:#1C1C1C;line-height:24px;font-family:sans-serif;">3</td>
                          </tr>
                        </table>
                      </td>
                      <td style="padding-left:10px;vertical-align:middle;">
                        <p style="font-size:13px;color:#374151;margin:0;font-family:sans-serif;line-height:1.5;">Get Pro for free — your partner's plan covers both of you 🎉</p>
                      </td>
                    </tr>
                  </table>
                </td>
              </tr>
<!-- Security note -->
              <tr>
                <td>
                  <table width="100%" cellpadding="0" cellspacing="0" border="0">
                    <tr>
                      <td style="background-color:#f9fafb;border-radius:8px;padding:12px 14px;">
                        <p style="font-size:12px;color:#9ca3af;margin:0;line-height:1.6;font-family:sans-serif;">
                          🔒 This invite was meant for you. If you didn't expect it, you can safely ignore this email — nothing will change.
                        </p>
                      </td>
                    </tr>
                  </table>
                </td>
              </tr>

            </table>
          </td>
        </tr>

        <!-- Footer -->
        <tr>
          <td style="background-color:#1C1C1C;padding:20px 32px;text-align:center;">
            <p style="font-size:12px;color:rgba(255,255,255,0.35);line-height:1.6;margin:0;font-family:sans-serif;">
              You received this invite because someone shared a Beebas debt plan with you.<br>
              Questions? Contact us at <span style="color:#FFD000;">admin@beebas.my</span>
            </p>
          </td>
        </tr>

      </table>
      <!-- End Main Container -->

    </td>
  </tr>
</table>

</body>
</html>`
}


/**
 * R-12 / AP-09: admin alert for Stripe lifecycle events (refund, dispute,
 * payment failed, trial ending). Internal only — goes to the admin address;
 * no customer ever receives this template.
 */
export function buildAdminAlertHtml(data: {
  eventType: string
  objectId: string | null
  action: string
  summary: string
  userEmail?: string | null
}): string {
  const row = (label: string, value: string) => `
            <tr>
              <td style="padding:10px 0;border-bottom:1px solid #f3f4f6;font-size:13px;color:#888;width:150px;">${label}</td>
              <td style="padding:10px 0;border-bottom:1px solid #f3f4f6;font-size:14px;color:#1C1C1C;font-weight:600;">${value}</td>
            </tr>`
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>Beebas billing alert</title>
</head>
<body style="margin:0;padding:0;background:#f3f4f6;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#f3f4f6;padding:32px 16px;">
    <tr><td align="center">
      <table width="560" cellpadding="0" cellspacing="0" style="max-width:560px;width:100%;">
        <tr>
          <td style="background:#1C1C1C;border-radius:16px 16px 0 0;padding:20px 28px;">
            <span style="color:#FFD000;font-weight:800;font-size:18px;">🐝 Beebas billing alert</span>
            <p style="color:rgba(255,255,255,0.4);font-size:12px;margin:6px 0 0 0;text-transform:uppercase;letter-spacing:0.08em;">${data.action}</p>
          </td>
        </tr>
        <tr>
          <td style="background:#fff;padding:24px 28px;border-radius:0 0 16px 16px;">
            ${row('Event type', data.eventType)}
            ${row('Stripe object', data.objectId ?? '—')}
            ${row('Action taken', data.action)}
            ${row('User', data.userEmail ?? 'unmapped')}
            <p style="font-size:14px;color:#1C1C1C;line-height:1.6;margin:16px 0 0 0;">${data.summary}</p>
            <p style="font-size:12px;color:#ccc;margin:24px 0 0 0;text-align:center;">
              Beebas · internal alert (AP-09) · <a href="https://beebas.my" style="color:#ccc;text-decoration:none;">beebas.my</a>
            </p>
          </td>
        </tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`
}