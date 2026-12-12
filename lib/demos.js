/**
 * Anonymized, realistic demo offers freshers actually receive.
 * Figures mirror common campus-offer structures (amounts in annual INR).
 */
export const DEMO_OFFERS = [
  {
    id: 'it-services-get',
    label: 'IT Services GET',
    blurb: '₹4.5 LPA with a 1-year ₹50,000 service bond',
    offer: {
      company: 'IT Services GET',
      role: 'Graduate Engineer Trainee',
      location: 'Pan India',
      ctc: 450000,
      fixedPay: 450000,
      bondAmount: 50000,
      bondYears: 1,
      noticeDays: 90,
      probationMonths: 6,
    },
  },
  {
    id: 'agritech-get',
    label: 'AgriTech GET',
    blurb: '₹6.69L CTC, ₹5.25L fixed, retention after 3 years',
    offer: {
      company: 'AgriTech GET',
      role: 'Graduate Engineer Trainee (IT)',
      location: 'Ahmedabad / Hyderabad',
      ctc: 668750,
      fixedPay: 525000,
      retentionBonus: 100000,
      retentionYears: 3,
      employerPF: 25200,
      gratuity: 18550,
      noticeDays: 60,
      probationMonths: 6,
    },
  },
  {
    id: 'product-sde',
    label: 'Product SDE',
    blurb: '₹12 LPA CTC, 20% variable + ₹1L joining bonus',
    offer: {
      company: 'Product SDE',
      role: 'Software Development Engineer',
      location: 'Bengaluru',
      ctc: 1200000,
      fixedPay: 860000,
      variablePay: 240000,
      joiningBonus: 100000,
      joiningClawback: true,
      noticeDays: 60,
      probationMonths: 6,
    },
  },
];

export const SAMPLE_OFFER_TEXT = `Dear Candidate,

We are pleased to offer you the position of Graduate Engineer Trainee at our Hyderabad office.
Your total CTC will be ₹6,68,750 per annum. The fixed pay component is ₹5,25,000 per annum,
which includes basic salary of ₹2,10,000 and HRA of ₹1,05,000. You will also receive a
retention bonus of ₹1,00,000 payable after completion of 3 years of service. Employer PF
contribution of ₹25,200 and gratuity of ₹18,550 are included in the CTC.
The notice period is 60 days and the probation period is 6 months.`;
