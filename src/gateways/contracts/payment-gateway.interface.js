class PaymentGateway {
  constructor() {
    if (new.target === PaymentGateway) {
      throw new Error("PaymentGateway cannot be instantiated directly.");
    }
  }

  /**
   * Send a payment request to the provider.
   *
   * @param {Object} params
   * @param {Object} params.payment
   * @param {Object} params.order
   * @param {string} params.callbackUrl
   */
  async createPayment({ payment, order, callbackUrl }) {
    throw new Error("createPayment() must be implemented by the gateway.");
  }

  /**
   * Verify the payment with the provider's server.
   *
   * @param {Object} params
   * @param {Object} params.payment
   * @param {Object} params.order
   * @param {Object} params.callbackData
   */
  async verifyPayment({ payment, order, callbackData }) {
    throw new Error("verifyPayment() must be implemented by the gateway.");
  }
}

module.exports = PaymentGateway;
