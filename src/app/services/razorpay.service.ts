import { Injectable } from '@angular/core';
import { environment } from '../../environments/environment';

declare var Razorpay: any;

@Injectable({
  providedIn: 'root'
})
export class RazorpayService {

  constructor() {}

  // Dynamically load Razorpay Checkout Script
  private loadRazorpayScript(): Promise<boolean> {
    return new Promise((resolve) => {
      if (typeof Razorpay !== 'undefined') {
        resolve(true);
        return;
      }
      const script = document.createElement('script');
      script.src = 'https://checkout.razorpay.com/v1/checkout.js';
      script.async = true;
      script.onload = () => {
        resolve(true);
      };
      script.onerror = () => {
        resolve(false);
      };
      document.body.appendChild(script);
    });
  }

  // Open Razorpay Checkout Modal
  async checkout(
    amount: number, 
    description: string, 
    prefill: { name: string; email: string; contact: string },
    subscriptionId?: string,
    isTrial?: boolean
  ): Promise<any> {
    const isNative = (window as any).Capacitor?.isNative;
    const rzpKey = environment.razorpayKey || 'rzp_test_T8EhmZxWcNhEgt';

    if (isNative) {
      const checkoutUrl = `https://topper-5bbaa.web.app/assets/checkout.html?` + 
        `key=${encodeURIComponent(rzpKey)}` +
        `&amount=${amount}` +
        `&description=${encodeURIComponent(description)}` +
        `&name=${encodeURIComponent(prefill.name || '')}` +
        `&email=${encodeURIComponent(prefill.email || '')}` +
        `&contact=${encodeURIComponent(prefill.contact || '')}` +
        (subscriptionId ? `&subscription_id=${encodeURIComponent(subscriptionId)}` : '');
      
      window.open(checkoutUrl, '_system');
      return { isRedirected: true };
    }

    const isLoaded = await this.loadRazorpayScript();
    if (!isLoaded) {
      throw new Error('Razorpay SDK failed to load. Please check your internet connection.');
    }

    return new Promise((resolve, reject) => {
      const options: any = {
        key: rzpKey,
        name: 'Topper AI Tutor',
        description: isTrial ? '7-Day Trial - Unlimited Stories' : 'Monthly Subscription - Unlimited Stories',
        image: 'assets/logo.png', // Fallback to asset logo
        prefill: {
          name: prefill.name || '',
          email: prefill.email || '',
          contact: prefill.contact || ''
        },
        theme: {
          color: '#7000FF' // Purple brand color
        },
        handler: (response: any) => {
          if (response && response.razorpay_payment_id) {
            console.log('Payment Successful:', response);
            resolve(response);
          } else {
            reject(new Error('Payment handler did not return a valid payment ID.'));
          }
        },
        modal: {
          ondismiss: () => {
            console.log('Razorpay payment cancelled.');
            reject(new Error('PAYMENT_CANCELLED'));
          }
        }
      };

      if (subscriptionId && !subscriptionId.startsWith('mock_sub_')) {
        options.subscription_id = subscriptionId;
      } else {
        options.amount = amount * 100;
        options.currency = 'INR';
      }
 
      try {
        const rzp = new Razorpay(options);
        rzp.open();
      } catch (err) {
        reject(err);
      }
    });
  }
}
