import nodemailer from 'nodemailer'

export function sendSystemMail({ to, bcc, subject, text }) {
  const transporter = nodemailer.createTransport({
    service: 'gmail',
    connectionTimeout: 10000,
    socketTimeout: 10000,
    auth: { user: process.env.SENDER_EMAIL, pass: process.env.SENDER_PASSWORD }
  })
  return transporter.sendMail({ from: `"班級導師系統" <${process.env.SENDER_EMAIL}>`, to, bcc, subject, text })
}
