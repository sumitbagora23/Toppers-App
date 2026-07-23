import { Injectable } from '@angular/core';
import { initializeApp, FirebaseApp } from 'firebase/app';
import { 
  getFirestore, 
  Firestore, 
  doc, 
  setDoc, 
  getDoc, 
  collection, 
  addDoc, 
  query, 
  orderBy, 
  getDocs, 
  limit,
  serverTimestamp
} from 'firebase/firestore';
import { getAuth, Auth } from 'firebase/auth';
import { environment } from '../../environments/environment';
import { FacebookAnalytics } from '@capgo/capacitor-facebook-analytics';

@Injectable({
  providedIn: 'root'
})
export class FirebaseService {
  private app!: FirebaseApp;
  private db!: Firestore;
  private auth!: Auth;
  private isInitialized = false;

  // Play Store review account. Signs in with a fixed OTP (see AuthPage) and is
  // always treated as an active subscriber so reviewers can reach every feature
  // without paying. Remove this and REVIEW_OTP once review is complete.
  static readonly REVIEW_PHONE = '9999999999';

  isReviewAccount(phone: string | null | undefined): boolean {
    return phone === FirebaseService.REVIEW_PHONE;
  }

  private buildReviewProfile() {
    return {
      phone: FirebaseService.REVIEW_PHONE,
      name: 'Play Reviewer',
      board: 'CBSE',
      grade: '10',
      subjects: ['Mathematics', 'Science', 'English'],
      quiz: { lastQuizAttempt: new Date().toISOString(), lastQuizCorrect: 4, lastQuizTotal: 5 },
      updatedAt: new Date().toISOString()
    };
  }

  private buildReviewSubscription() {
    const endDate = new Date();
    endDate.setFullYear(endDate.getFullYear() + 10);
    return {
      status: 'active',
      isTrial: false,
      paymentId: 'play-review-comp',
      endDate: endDate.toISOString(),
      subscriptionEndDate: endDate.toISOString(),
      trialEndDate: null,
      hasUsedTrial: false,
      updatedAt: new Date().toISOString()
    };
  }

  constructor() {
    try {
      if (environment.firebase && environment.firebase.apiKey) {
        this.app = initializeApp(environment.firebase);
        this.db = getFirestore(this.app);
        this.auth = getAuth(this.app);
        this.isInitialized = true;
        console.log('Firebase and Auth initialized successfully.');
      } else {
        console.warn('Firebase config is missing. Operating in mock local storage mode.');
      }
    } catch (error) {
      console.error('Error initializing Firebase, falling back to mock mode:', error);
    }
  }

  getAuthInstance(): Auth {
    return this.auth;
  }

  getIsInitialized(): boolean {
    return this.isInitialized;
  }

  // Get current logged in user phone from localStorage
  getCurrentUserPhone(): string | null {
    return localStorage.getItem('topper_user_phone') || localStorage.getItem('userNumber');
  }

  // Set current user phone
  setCurrentUserPhone(phone: string): void {
    localStorage.setItem('topper_user_phone', phone);
    localStorage.setItem('userNumber', phone);

    // Pages that read these flags directly still see the review account as paid
    // on a fresh device, where nothing has been cached yet.
    if (this.isReviewAccount(phone)) {
      localStorage.setItem('topper_premium_paid', 'true');
      localStorage.setItem('topper_subscription', JSON.stringify(this.buildReviewSubscription()));
      localStorage.setItem('topper_user_profile', JSON.stringify(this.buildReviewProfile()));
    }
  }

  // Clear session
  logout(): void {
    localStorage.removeItem('topper_user_phone');
    localStorage.removeItem('userNumber');
    localStorage.removeItem('topper_user_profile');
  }

  // Save user profile
  async saveUserProfile(profile: { name: string; gender?: string; board?: string; grade: string; subjects: string[] }): Promise<void> {
    const phone = this.getCurrentUserPhone();
    if (!phone) throw new Error('No user phone number found in session.');

    const userData = {
      phone,
      ...profile,
      updatedAt: new Date().toISOString()
    };

    // Save locally
    localStorage.setItem('topper_user_profile', JSON.stringify(userData));

    if (this.isInitialized) {
      try {
        const userDocRef = doc(this.db, 'users', phone);
        await setDoc(userDocRef, userData, { merge: true });
        console.log('User profile saved to Firebase.');
      } catch (error) {
        console.error('Failed to save profile to Firebase, fallback to local storage:', error);
      }
    }
  }

  // Get user profile
  async getUserProfile(): Promise<any | null> {
    const phone = this.getCurrentUserPhone();
    if (!phone) return null;

    if (this.isReviewAccount(phone)) {
      return this.buildReviewProfile();
    }

    // Try local storage first for quick response
    const localProfile = localStorage.getItem('topper_user_profile');
    if (localProfile) {
      try {
        return JSON.parse(localProfile);
      } catch (e) {
        // Ignore
      }
    }

    if (this.isInitialized) {
      try {
        const userDocRef = doc(this.db, 'users', phone);
        const docSnap = await getDoc(userDocRef);
        if (docSnap.exists()) {
          const data = docSnap.data();
          localStorage.setItem('topper_user_profile', JSON.stringify(data));
          return data;
        }
      } catch (error) {
        console.error('Failed to fetch profile from Firebase:', error);
      }
    }

    return null;
  }

  // Save Quiz Result
  async saveQuizResult(score: number, total: number, answers: any[]): Promise<void> {
    const phone = this.getCurrentUserPhone() || 'anonymous';
    const resultData = {
      phone,
      score,
      total,
      answers,
      timestamp: new Date().toISOString()
    };

    // Save locally
    const localResults = JSON.parse(localStorage.getItem('topper_quiz_results') || '[]');
    localResults.push(resultData);
    localStorage.setItem('topper_quiz_results', JSON.stringify(localResults));
    localStorage.setItem('topper_last_quiz_attempt', JSON.stringify({
      lastQuizAttempt: new Date().toISOString(),
      lastQuizCorrect: score,
      lastQuizTotal: total
    }));

    if (this.isInitialized) {
      try {
        const resultsCol = collection(this.db, 'quiz_results');
        await addDoc(resultsCol, {
          ...resultData,
          firebaseTimestamp: serverTimestamp()
        });

        // Save attempts data directly to the user's document in Firestore
        const userDocRef = doc(this.db, 'users', phone);
        await setDoc(userDocRef, {
          quiz: {
            lastQuizAttempt: new Date().toISOString(),
            lastQuizCorrect: score,
            lastQuizTotal: total
          }
        }, { merge: true });

        console.log('Quiz result and user attempt metadata saved to Firebase.');
      } catch (error) {
        console.error('Failed to save quiz result to Firebase:', error);
      }
    }
  }

  // Save Mock Test Result
  async saveMockTestResult(phone: string, mockData: any): Promise<void> {
    // Save locally
    localStorage.setItem('topper_mock_test_result', JSON.stringify(mockData));

    if (this.isInitialized) {
      try {
        const userDocRef = doc(this.db, 'users', phone);
        await setDoc(userDocRef, {
          mockTest: {
            ...mockData,
            timestamp: new Date().toISOString()
          }
        }, { merge: true });
        console.log('Mock test result saved to Firestore user doc:', mockData);
      } catch (error) {
        console.error('Failed to save mock test to Firestore:', error);
      }
    }
  }

  // Save Chat Message
  async saveChatMessage(message: { sender: 'user' | 'ai'; text: string }): Promise<void> {
    const phone = this.getCurrentUserPhone() || 'anonymous';
    const chatMsg = {
      ...message,
      timestamp: new Date().toISOString()
    };

    // Save locally
    const chatHistory = JSON.parse(localStorage.getItem(`topper_chat_${phone}`) || '[]');
    chatHistory.push(chatMsg);
    localStorage.setItem(`topper_chat_${phone}`, JSON.stringify(chatHistory));

    if (this.isInitialized) {
      try {
        const chatCol = collection(this.db, 'users', phone, 'chats');
        await addDoc(chatCol, {
          ...chatMsg,
          firebaseTimestamp: serverTimestamp()
        });
        console.log('Chat message saved to Firebase.');
      } catch (error) {
        console.error('Failed to save chat message to Firebase:', error);
      }
    }
  }

  // Fetch Chat History
  async getChatHistory(): Promise<any[]> {
    const phone = this.getCurrentUserPhone() || 'anonymous';
    
    // Local fallback
    const localChat = JSON.parse(localStorage.getItem(`topper_chat_${phone}`) || '[]');

    if (this.isInitialized) {
      try {
        const chatCol = collection(this.db, 'users', phone, 'chats');
        const q = query(chatCol, orderBy('timestamp', 'asc'), limit(50));
        const querySnapshot = await getDocs(q);
        const firebaseChat: any[] = [];
        querySnapshot.forEach((doc) => {
          firebaseChat.push(doc.data());
        });
        if (firebaseChat.length > 0) {
          localStorage.setItem(`topper_chat_${phone}`, JSON.stringify(firebaseChat));
          return firebaseChat;
        }
      } catch (error) {
        console.error('Failed to fetch chat history from Firebase, returning local copy:', error);
      }
    }

    return localChat;
  }

  interval: any = null;

  // Activate subscription after payment
  async activateSubscriptionAfterPayment(phone: string, paymentId: string, planType: 'trial' | 'regular'): Promise<void> {
    const now = new Date();
    const isTrial = planType === 'trial';
    let subscriptionData: any = {
      status: 'active',
      paymentId: paymentId,
      updatedAt: now.toISOString()
    };

    if (isTrial) {
      const trialEndDate = new Date(now);
      trialEndDate.setDate(trialEndDate.getDate() + 7); // Adds 7 days for the trial
      
      const subscriptionEndDate = new Date(trialEndDate);
      subscriptionEndDate.setMonth(subscriptionEndDate.getMonth() + 1); // Sets billing end date

      subscriptionData = {
        ...subscriptionData,
        isTrial: true,
        trialEndDate: trialEndDate.toISOString(),
        subscriptionEndDate: subscriptionEndDate.toISOString(),
        scheduleAt: trialEndDate.toISOString(),
        hasUsedTrial: true
      };
    } else {
      const endDate = new Date(now);
      endDate.setDate(now.getDate() + 30); // 1 month

      subscriptionData = {
        ...subscriptionData,
        isTrial: false,
        endDate: endDate.toISOString(),
        trialEndDate: null,
        subscriptionEndDate: endDate.toISOString()
      };
    }

    // Save locally
    localStorage.setItem('topper_premium_paid', 'true');
    localStorage.setItem('topper_subscription', JSON.stringify(subscriptionData));

    // Save in Firestore
    if (this.isInitialized) {
      try {
        const userDocRef = doc(this.db, 'users', phone);
        await setDoc(userDocRef, { 
          subscription: subscriptionData,
          razorpaySubscription: {
            status: 'active',
            paymentId: paymentId,
            updatedAt: now.toISOString()
          }
        }, { merge: true });
        console.log('Subscription activated in Firestore:', subscriptionData);
      } catch (error) {
        console.error('Failed to activate subscription in Firestore:', error);
      }
    }
  }

  // Contact Firebase: create Razorpay subscription entity mock / poll trigger
  async createRazorpaySarthiSubscription(phone: string): Promise<any> {
    const tempId = 'temp_sub_' + Math.random().toString(36).substring(2, 10).toUpperCase();
    const tempData = {
      id: tempId,
      status: 'created',
      createdAt: new Date().toISOString()
    };

    if (this.isInitialized) {
      try {
        const userDocRef = doc(this.db, 'users', phone);
        await setDoc(userDocRef, {
          razorpaySubscription: tempData
        }, { merge: true });
        console.log('[FirebaseService] Temporary subscription trigger written, waiting for backend...', tempId);

        // Poll every 500ms for up to 3 seconds for backend trigger to populate real subscription_id
        for (let i = 0; i < 6; i++) {
          await new Promise(resolve => setTimeout(resolve, 500));
          const docSnap = await getDoc(userDocRef);
          if (docSnap.exists()) {
            const data = docSnap.data();
            const rzpSub = data ? data['razorpaySubscription'] : null;
            if (rzpSub && rzpSub.id && rzpSub.id.startsWith('sub_') && !rzpSub.id.startsWith('temp_sub_')) {
              console.log('[FirebaseService] Real Razorpay subscription ID populated by backend:', rzpSub.id);
              localStorage.setItem('topper_subscription_id', rzpSub.id);
              return rzpSub;
            }
          }
        }
      } catch (e) {
        console.error('Failed to save mock subscription doc:', e);
      }
    }

    // Fallback mock ID for offline / local mode
    const mockId = 'mock_sub_' + Math.random().toString(36).substring(2, 10).toUpperCase();
    const mockData = { id: mockId, status: 'created', createdAt: new Date().toISOString() };
    localStorage.setItem('topper_subscription_id', mockId);
    return mockData;
  }

  // Fetch updated subscription detail
  async getUserSubscription(phone: string, forceRefresh = false): Promise<any | null> {
    if (this.isReviewAccount(phone)) {
      return this.buildReviewSubscription();
    }

    // Check local storage first
    if (!forceRefresh) {
      const localSub = localStorage.getItem('topper_subscription');
      if (localSub) {
        try {
          return JSON.parse(localSub);
        } catch (e) {}
      }
    }

    if (this.isInitialized) {
      try {
        const userDocRef = doc(this.db, 'users', phone);
        const docSnap = await getDoc(userDocRef);
        if (docSnap.exists()) {
          const data = docSnap.data();
          let sub = data ? data['subscription'] : null;
          const rzpSub = data ? data['razorpaySubscription'] : null;
          if (rzpSub && rzpSub.status === 'active') {
            if (!sub) {
              sub = { status: 'active' };
            } else {
              sub.status = 'active';
            }
          }
          if (sub) {
            localStorage.setItem('topper_subscription', JSON.stringify(sub));
            return sub;
          }
        }
      } catch (error) {
        console.error('Failed to fetch subscription from Firestore:', error);
      }
    }

    return null;
  }

  // Fetch subscription status directly from the Firebase Cloud Function API
  async fetchRazorpaySubscriptionStatus(subscriptionId: string): Promise<any> {
    const baseUrl = (environment as any).functionsBaseUrl || 'https://us-central1-bhartievents-7ab0d.cloudfunctions.net';
    const endpoint = `${baseUrl}/getPaymentDetailsBySubscriptionId`;
    
    try {
      // First try sending a GET request with subscriptionId query parameter
      const getUrl = `${endpoint}?subscriptionId=${subscriptionId}&subscription_id=${subscriptionId}`;
      const response = await fetch(getUrl, {
        method: 'GET',
        headers: { 'Accept': 'application/json' }
      });
      
      if (response.ok) {
        const data = await response.json();
        console.log('[FirebaseService] Fetch status from endpoint succeeded:', data);
        return data;
      }
    } catch (e) {
      console.warn('GET request to subscription details endpoint failed, trying POST...', e);
    }
    
    try {
      // Fallback: try POST request
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
        body: JSON.stringify({ subscriptionId, subscription_id: subscriptionId })
      });
      
      if (response.ok) {
        const data = await response.json();
        console.log('[FirebaseService] POST request to subscription details endpoint succeeded:', data);
        return data;
      }
    } catch (e) {
      console.error('POST request to subscription details endpoint failed:', e);
    }
    
    return null;
  }

  /**
   * Generates a personalized study plan using the Gemini API based on a student's test results.
   */
  async generateAIStudyPlan(phone: string, resultObject: any): Promise<any> {
    const apiKey = environment.firebase.apiKey;
    const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${apiKey}`;

    const formattedResult = {
      score: resultObject.score !== undefined ? resultObject.score : 3,
      maxScore: resultObject.total !== undefined ? resultObject.total : 5,
      answers: resultObject.answers || []
    };

    const promptText = `
You will receive a JSON object containing a student's complete test performance.

Your task is to analyze the data and return **ONLY a valid JSON object** (no markdown, no explanation).

### Rules

1. Convert the student's score to a **100-mark scale**.

   * Formula:
     * totalMarks = 100
     * obtainMarks = round((score / maxScore) * 100)
   * Never return decimal values.

2. Estimate a realistic prelims cutoff for this test.

   * Cutoff should depend on:
     * number of questions
     * overall difficulty
     * marks distribution
     * easy/medium/hard ratio
   * Keep cutoff between **45–75** (out of 100).
   * Return an integer only.

3. Calculate:
   gapToClear = max(expectedCutoff - obtainMarks, 0)

4. prelimsScore should be:
   "<obtainMarks>/100"

5. Also generate useful insights for the report.

Return this exact JSON structure:

{
  "totalMarks": 100,
  "obtainMarks": 0,
  "prelimsScore": "0/100",
  "expectedCutoff": 0,
  "gapToClear": 0,

  "performanceLevel": "",
  "passProbability": "",
  "accuracy": 0,
  "readinessIndex": 0,

  "strengths": [
    ""
  ],

  "weakAreas": [
    ""
  ],

  "focusSubjects": [],

  "keyInsight": "",

  "recommendation": "",

  "studyPlan": {
    "dailyQuestions": 0,
    "revisionHours": 0,
    "mockTestsPerWeek": 0
  },

  "summary": ""
}

### Guidelines

* accuracy should represent estimated answering accuracy (0–100).

* readinessIndex should be based on overall preparedness (0–100).

* performanceLevel should be one of:
  * Excellent
  * Good
  * Average
  * Below Average
  * Needs Improvement

* passProbability should be one of:
  * Very High
  * High
  * Moderate
  * Low
  * Very Low

* strengths should list subjects where performance is comparatively good.

* weakAreas should list subjects needing improvement.

* focusSubjects should recommend top 3 subjects to improve.

* keyInsight should be a concise one-line observation.

* recommendation should be motivational but practical (maximum 2 sentences).

* summary should be a short report (2–3 sentences).

Return ONLY the JSON object.

Input:
${JSON.stringify(formattedResult)}`;

    const requestBody = {
      contents: [
        {
          parts: [
            { text: promptText }
          ]
        }
      ],
      generationConfig: {
        responseMimeType: "application/json"
      }
    };

    // Dynamically calculate fallback report properties based on score
    const obtainMarks = Math.round((formattedResult.score / formattedResult.maxScore) * 100);
    const expectedCutoff = 65;
    const gapToClear = Math.max(expectedCutoff - obtainMarks, 0);
    const prelimsScore = `${obtainMarks}/100`;

    let performanceLevel = "Average";
    let passProbability = "Moderate";
    let keyInsight = "Solid language skills, but quantitative logic needs stronger foundations.";
    let recommendation = "Focus on daily Math exercises and review key formulas for 20 minutes.";

    if (obtainMarks >= 80) {
      performanceLevel = "Excellent";
      passProbability = "Very High";
      keyInsight = "Outstanding performance across all core subjects!";
      recommendation = "Keep taking mock tests to maintain your pace and accuracy.";
    } else if (obtainMarks >= 60) {
      performanceLevel = "Good";
      passProbability = "High";
      keyInsight = "Great foundation, focus on speed and minor weak topics.";
      recommendation = "Practice 15 targeted questions daily in weak areas.";
    } else if (obtainMarks < 40) {
      performanceLevel = "Needs Improvement";
      passProbability = "Low";
      keyInsight = "Significant gaps identified in core conceptual logic.";
      recommendation = "Review basic concepts for 1 hour daily and clear doubts with your tutor.";
    }

    const fallbackReport = {
      totalMarks: 100,
      obtainMarks,
      prelimsScore,
      expectedCutoff,
      gapToClear,
      performanceLevel,
      passProbability,
      accuracy: Math.round((formattedResult.score / formattedResult.maxScore) * 100),
      readinessIndex: obtainMarks,
      strengths: ["English", "Hindi"],
      weakAreas: ["Math", "Social Studies"],
      focusSubjects: ["Math", "Social Studies"],
      keyInsight,
      recommendation,
      studyPlan: {
        dailyQuestions: obtainMarks < 60 ? 25 : 15,
        revisionHours: obtainMarks < 60 ? 2.5 : 1.5,
        mockTestsPerWeek: obtainMarks < 60 ? 2 : 1
      },
      summary: `The student achieved a score of ${prelimsScore}. Focus on core concepts to clear the prelims cutoff.`
    };

    try {
      console.log('[FirebaseService] Requesting study plan from Gemini...');
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(requestBody)
      });
      const data = await response.json();
      const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
      if (text) {
        const planReport = JSON.parse(text.trim());
        console.log('[FirebaseService] Gemini plan generated successfully:', planReport);
        
        // Save locally
        localStorage.setItem('topper_study_plan_report', JSON.stringify(planReport));

        // Save in Firestore
        if (this.isInitialized) {
          const userDocRef = doc(this.db, 'users', phone);
          await setDoc(userDocRef, { studyPlanReport: planReport }, { merge: true });
        }
        return planReport;
      }
    } catch (e) {
      console.error('[FirebaseService] Failed to generate AI study plan report, saving fallback:', e);
    }

    // Save fallback report locally so the app operates cleanly offline
    localStorage.setItem('topper_study_plan_report', JSON.stringify(fallbackReport));
    if (this.isInitialized) {
      try {
        const userDocRef = doc(this.db, 'users', phone);
        await setDoc(userDocRef, { studyPlanReport: fallbackReport }, { merge: true });
      } catch (err) {}
    }
    return fallbackReport;
  }

  /**
   * Requests an AI evaluation of mock test results using the Gemini API.
   */
  async getAiResponseForMockTest(phone: string, mockData: any): Promise<string> {
    const apiKey = environment.firebase.apiKey;
    const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${apiKey}`;

    const promptText = `
Analyze the following student mock test performance and return a structured report evaluation.

Mock Test Data:
- Overall Readiness: ${mockData.overallReadiness}%
- Confidence Score: ${mockData.confidence}%
- Total Guesses: ${mockData.guesses}
- Subject-wise Accuracy: ${JSON.stringify(mockData.subjectAccuracy)}

Provide a concise, encouraging study plan summary (max 3 sentences) explaining their readiness, weak areas, and actionable advice to improve.
`;

    const requestBody = {
      contents: [
        {
          parts: [
            { text: promptText }
          ]
        }
      ]
    };

    try {
      console.log('[FirebaseService] Fetching mock test AI evaluation...');
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(requestBody)
      });
      const data = await response.json();
      const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
      if (text) {
        localStorage.setItem('topper_mock_ai_evaluation', text);
        return text;
      }
    } catch (e) {
      console.error('[FirebaseService] Failed to get AI evaluation for mock test:', e);
    }

    const fallbackEval = `You achieved an overall readiness of ${mockData.overallReadiness}%. Your confidence score is at ${mockData.confidence}%. Action items: Focus on strengthening your logic in the weakest areas, and practice 10 structured questions daily.`;
    localStorage.setItem('topper_mock_ai_evaluation', fallbackEval);
    return fallbackEval;
  }

  async logPurchaseEvent(amount: number, currency: string) {
    try {
      await FacebookAnalytics.logPurchase({
        amount: amount,
        currency: currency
      });
    } catch (error) {
      console.error('❌ FB Purchase event failed:', error);
    }
  }
}
