const functions = require('firebase-functions');
const admin = require('firebase-admin');
const sgMail = require('@sendgrid/mail');

admin.initializeApp();
sgMail.setApiKey(functions.config().sendgrid.apikey); 

exports.sendInquiryEmail = functions.https.onCall((data, context) => {
  const { firstName, lastName, email, message } = data;

  const msg = {
    to: 'shaurya@incntr.com', 
    from: email,
    subject: 'SJIC Lab App: New Inquiry Received',
    html: `
      <p><strong>First Name:</strong> ${firstName}</p>
      <p><strong>Last Name:</strong> ${lastName}</p>
      <p><strong>Email:</strong> ${email}</p>
      <p><strong>Message:</strong> ${message}</p>
    `,
  };

  return sgMail
    .send(msg)
    .then(() => {
      return { success: true };
    })
    .catch((error) => {
      console.error('Error sending email:', error);
      throw new functions.https.HttpsError('internal', 'Failed to send email');
    });
});
