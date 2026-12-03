import { env } from "../config/env.js";

/**
 * Abstract SMS provider interface.
 * Implement sendOtp(phone, otp) for MSG91, Twilio, Fast2SMS, etc.
 */
class SmsProvider {
  async sendOtp(_phone, _otp) {
    throw new Error("sendOtp() not implemented");
  }
}

class DevConsoleSmsProvider extends SmsProvider {
  async sendOtp(phone, otp) {
    console.log(`\n[DEV SMS] OTP for ${phone}: ${otp}\n`);
    return { delivered: true, provider: "dev-console" };
  }
}

export function getSmsProvider() {
  // Future: switch on process.env.SMS_PROVIDER (msg91, twilio, fast2sms)
  if (env.otpDevMode) {
    return new DevConsoleSmsProvider();
  }
  return new DevConsoleSmsProvider();
}
