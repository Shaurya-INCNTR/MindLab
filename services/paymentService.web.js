// Web-compatible payment service using Stripe.js
import { buildApiUrl } from '../config/apiConfig';

// For web, we'll use Stripe.js instead of stripe-react-native
const STRIPE_PUBLISHABLE_KEY = 'pk_test_51234567890123456789012345678901234567890123456789012345678901234567890123456789012345678901234567890'; // Replace with your actual key

class PaymentServiceWeb {
  constructor() {
    this.stripe = null;
    this.initialized = false;
  }

  async initialize() {
    if (!this.initialized) {
      try {
        // Load Stripe.js dynamically for web
        if (typeof window !== 'undefined' && !window.Stripe) {
          const script = document.createElement('script');
          script.src = 'https://js.stripe.com/v3/';
          script.async = true;
          document.head.appendChild(script);
          
          await new Promise((resolve, reject) => {
            script.onload = resolve;
            script.onerror = reject;
          });
        }
        
        if (window.Stripe) {
          this.stripe = window.Stripe(STRIPE_PUBLISHABLE_KEY);
          this.initialized = true;
        }
      } catch (error) {
        console.warn('Stripe.js failed to load, falling back to demo mode:', error);
        this.initialized = false;
      }
    }
  }

  async createPaymentIntent(amount, currency = 'usd', metadata = {}) {
    try {
      const response = await fetch(buildApiUrl('/create-payment-intent'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          amount: Math.round(amount * 100), // Convert to cents
          currency,
          metadata,
        }),
      });

      const data = await response.json();
      
      if (!response.ok) {
        throw new Error(data.error || 'Failed to create payment intent');
      }

      return data.client_secret;
    } catch (error) {
      console.error('Payment intent creation error:', error);
      throw error;
    }
  }

  async processCardPayment(cardData, amount, metadata = {}) {
    try {
      await this.initialize();

      if (!this.stripe) {
        // Fallback to demo payment if Stripe.js is not available
        console.warn('Stripe.js not available, using demo payment');
        return await this.processDemoPayment(cardData, amount, metadata);
      }

      // Create payment method using Stripe.js
      const { paymentMethod, error: paymentMethodError } = await this.stripe.createPaymentMethod({
        type: 'card',
        card: {
          number: cardData.cardNumber.replace(/\s/g, ''),
          exp_month: parseInt(cardData.expiryDate.split('/')[0]),
          exp_year: parseInt('20' + cardData.expiryDate.split('/')[1]),
          cvc: cardData.cvv,
        },
        billing_details: {
          name: cardData.holderName,
          address: {
            postal_code: cardData.zipCode,
          },
        },
      });

      if (paymentMethodError) {
        throw new Error(paymentMethodError.message);
      }

      // Create payment intent on server
      const clientSecret = await this.createPaymentIntent(amount, 'usd', metadata);

      // Confirm payment
      const { paymentIntent, error: confirmError } = await this.stripe.confirmCardPayment(clientSecret, {
        payment_method: paymentMethod.id,
      });

      if (confirmError) {
        throw new Error(confirmError.message);
      }

      return {
        success: true,
        paymentIntentId: paymentIntent.id,
        status: paymentIntent.status,
      };
    } catch (error) {
      console.error('Card payment processing error:', error);
      return {
        success: false,
        error: error.message,
      };
    }
  }

  // Fallback payment processing using backend simulation
  async processPaymentFallback(cardData, amount, metadata = {}) {
    try {
      const response = await fetch(buildApiUrl('/process-payment'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          card_number: cardData.cardNumber.replace(/\s/g, ''),
          expiry_month: parseInt(cardData.expiryDate.split('/')[0]),
          expiry_year: parseInt('20' + cardData.expiryDate.split('/')[1]),
          cvv: cardData.cvv,
          cardholder_name: cardData.holderName,
          zip_code: cardData.zipCode,
          amount: amount,
          metadata: metadata,
        }),
      });

      const data = await response.json();
      
      if (!response.ok) {
        throw new Error(data.error || 'Payment processing failed');
      }

      return {
        success: true,
        transaction_id: data.transaction_id,
        status: data.status,
      };
    } catch (error) {
      console.error('Fallback payment processing error:', error);
      return {
        success: false,
        error: error.message,
      };
    }
  }

  // Demo mode for testing without real payments
  async processDemoPayment(cardData, amount, metadata = {}) {
    // Simulate network delay
    await new Promise(resolve => setTimeout(resolve, 2000));
    
    // Basic card validation
    const cardNumber = cardData.cardNumber.replace(/\s/g, '');
    if (cardNumber.length < 13 || cardNumber.length > 19) {
      return {
        success: false,
        error: 'Invalid card number',
      };
    }

    // Simulate different card responses based on card number
    const lastDigit = parseInt(cardNumber.slice(-1));
    
    if (lastDigit === 2) {
      return {
        success: false,
        error: 'Card declined - insufficient funds',
      };
    }
    
    if (lastDigit === 4) {
      return {
        success: false,
        error: 'Card expired',
      };
    }
    
    if (lastDigit === 8) {
      return {
        success: false,
        error: 'Invalid CVV',
      };
    }

    // Success for all other cases
    return {
      success: true,
      transaction_id: `demo_${Date.now()}`,
      status: 'completed',
      demo_mode: true,
    };
  }

  // Web-specific method to create Stripe Elements for better UX
  async createStripeElements() {
    await this.initialize();
    
    if (!this.stripe) {
      return null;
    }

    const elements = this.stripe.elements();
    
    const cardElement = elements.create('card', {
      style: {
        base: {
          fontSize: '16px',
          color: '#424770',
          '::placeholder': {
            color: '#aab7c4',
          },
        },
        invalid: {
          color: '#9e2146',
        },
      },
    });

    return { elements, cardElement };
  }

  // ============================================
  // PayPal Integration Methods
  // ============================================

  /**
   * Create a PayPal order
   * @param {number} amount - Payment amount
   * @param {string} description - Description of the purchase
   * @param {string} bookingType - 'package_purchase', 'weekly_booking', or 'single_lesson'
   * @param {string} referenceId - Your internal reference ID (purchase_id, booking_id)
   * @returns {Promise<{success: boolean, order_id?: string, approval_url?: string, error?: string}>}
   */
  async createPayPalOrder(amount, description, bookingType = 'single_lesson', referenceId = null) {
    try {
      const url = buildApiUrl('/paypal/create-order');
      //console.log('PayPal API URL:', url);
      
      const requestBody = {
        amount,
        currency: 'USD',
        description,
        booking_type: bookingType,
        reference_id: referenceId || `order_${Date.now()}`
      };
      //console.log('PayPal request body:', JSON.stringify(requestBody));
      
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(requestBody)
      });
      
      //console.log('PayPal response status:', response.status);

      const data = await response.json();
      //console.log('PayPal response data:', JSON.stringify(data));

      if (response.ok && data.success) {
        return {
          success: true,
          order_id: data.order_id,
          approval_url: data.approval_url,
          status: data.status
        };
      } else {
        return {
          success: false,
          error: data.error || 'Failed to create PayPal order'
        };
      }
    } catch (error) {
      console.error('PayPal create order error:', error);
      return {
        success: false,
        error: error.message || 'Network error creating PayPal order'
      };
    }
  }

  /**
   * Capture (complete) a PayPal order after user approval
   * @param {string} orderId - The PayPal order ID to capture
   * @returns {Promise<{success: boolean, transaction_id?: string, amount?: string, error?: string}>}
   */
  async capturePayPalOrder(orderId) {
    try {
      const response = await fetch(buildApiUrl('/paypal/capture-order'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          order_id: orderId
        })
      });

      const data = await response.json();

      if (response.ok && data.success) {
        return {
          success: true,
          status: data.status,
          order_id: data.order_id,
          transaction_id: data.transaction_id,
          amount: data.amount,
          payer_email: data.payer_email,
          payer_name: data.payer_name
        };
      } else {
        return {
          success: false,
          error: data.error || 'Failed to capture PayPal payment'
        };
      }
    } catch (error) {
      console.error('PayPal capture error:', error);
      return {
        success: false,
        error: error.message || 'Network error capturing PayPal payment'
      };
    }
  }

  /**
   * Get PayPal order status
   * @param {string} orderId - The PayPal order ID to check
   * @returns {Promise<{success: boolean, status?: string, error?: string}>}
   */
  async getPayPalOrderStatus(orderId) {
    try {
      const response = await fetch(buildApiUrl(`/paypal/order-status/${orderId}`));
      const data = await response.json();

      if (response.ok && data.success) {
        return {
          success: true,
          order_id: data.order_id,
          status: data.status,
          create_time: data.create_time,
          update_time: data.update_time
        };
      } else {
        return {
          success: false,
          error: data.error || 'Failed to get order status'
        };
      }
    } catch (error) {
      console.error('PayPal status check error:', error);
      return {
        success: false,
        error: error.message || 'Network error checking PayPal status'
      };
    }
  }

  /**
   * Get PayPal client configuration
   * @returns {Promise<{client_id?: string, environment?: string, error?: string}>}
   */
  async getPayPalConfig() {
    try {
      const response = await fetch(buildApiUrl('/paypal/config'));
      const data = await response.json();

      return {
        client_id: data.client_id,
        environment: data.environment,
        currency: data.currency
      };
    } catch (error) {
      console.error('PayPal config error:', error);
      return {
        error: error.message || 'Failed to get PayPal config'
      };
    }
  }
}

export default new PaymentServiceWeb();