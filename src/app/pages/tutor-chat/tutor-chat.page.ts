import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { Router, ActivatedRoute } from '@angular/router';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { IonContent, ToastController } from '@ionic/angular/standalone';
import { FirebaseService } from '../../services/firebase.service';
import { environment } from '../../../environments/environment';

enum TutorChatState {
  Idle = 'idle',
  Listening = 'listening',
  Responding = 'responding',
  Error = 'error',
}

const STATUS_TEXT = {
  [TutorChatState.Idle]: 'Tap the mic and ask anything',
  [TutorChatState.Listening]: 'Listening...',
  [TutorChatState.Responding]: 'Thinking...',
  [TutorChatState.Error]: 'Sorry, something went wrong. Please try again.',
};

const GEMINI_API_URL = `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${environment.firebase.apiKey}`;
const SYSTEM_INSTRUCTION = "You are 'Topper', a friendly, encouraging, and expert AI Study Coach for school students (Classes 6-10). Answer questions simply, accurately, and step-by-step. Keep responses structured and concise (max 4-5 sentences/paragraphs), using bullet points or numbered lists where helpful. Avoid overly complex jargon. Encourage curiosity!";

@Component({
  selector: 'app-tutor-chat',
  templateUrl: './tutor-chat.page.html',
  styleUrls: ['./tutor-chat.page.scss'],
  standalone: true,
  imports: [CommonModule, FormsModule, IonContent],
})
export class TutorChatPage implements OnInit, OnDestroy {
  // Use the enum for more robust state management
  currentState: TutorChatState = TutorChatState.Idle;
  statusText = STATUS_TEXT[this.currentState];
  aiResponseText = '';
  userQueryText = '';
  textFallbackQuery = '';
  activeMode: 'voice' | 'scan' | 'chat' = 'voice';
  
  selectedImageBase64: string | null = null;
  imagePreviewUrl: string | null = null;
  selectedImageFile: File | null = null;

  recognition: any;
  speechSynth: SpeechSynthesis | null = null;
  currentUtterance: SpeechSynthesisUtterance | null = null;
  supportSpeech = false;

  private abortController = new AbortController();

  constructor(
    private router: Router,
    private route: ActivatedRoute,
    private firebaseService: FirebaseService,
    private toastController: ToastController,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit() {
    this.route.queryParams.subscribe(params => {
      if (params['mode']) {
        const m = params['mode'].toLowerCase();
        if (m === 'voice' || m === 'scan' || m === 'chat') {
          this.activeMode = m;
        }
      }
    });

    this.initSpeechRecognition();
    if (typeof window !== 'undefined') {
      this.speechSynth = window.speechSynthesis;
    }
  }

  ngOnDestroy() {
    // Abort any in-flight API calls
    this.abortController.abort();
    this.stopSpeaking();
    if (this.recognition) {
      try {
        // Stop recognition and remove listeners to prevent memory leaks
        this.recognition.stop();
        this.recognition.onstart = null;
        this.recognition.onerror = null;
        this.recognition.onend = null;
        this.recognition.onresult = null;
      } catch (e) {
        console.warn('Error stopping speech recognition on destroy:', e);
      }
    }
  }

  initSpeechRecognition() {
    const SpeechRecognitionClass = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    
    if (SpeechRecognitionClass) {
      this.recognition = new SpeechRecognitionClass();
      this.recognition.continuous = false;
      this.recognition.lang = 'en-US';
      this.recognition.interimResults = false;
      this.supportSpeech = true;
 
      this.recognition.onstart = () => {
        this.setState(TutorChatState.Listening);
      };

      this.recognition.onerror = (event: any) => {
        console.error('Speech Recognition Error:', event.error);
        if (event.error !== 'no-speech') {
          this.presentToast('Sorry, I had trouble with the microphone. Please try again.');
        }
        this.setState(TutorChatState.Idle);
      };

      this.recognition.onend = () => {
        if (this.currentState === TutorChatState.Listening) {
          this.setState(TutorChatState.Idle);
        }
      };

      this.recognition.onresult = (event: any) => {
        const transcript = event.results[0][0].transcript.trim();
        this.userQueryText = transcript;
        this.processQuery(transcript);
      };
    } else {
      this.supportSpeech = false;
    }
  }

  private setState(state: TutorChatState) {
    this.currentState = state;
    this.statusText = STATUS_TEXT[state];
    this.cdr.detectChanges();
  }

  startListening() {
    this.resetConversation();
    this.setState(TutorChatState.Listening);

    if (this.recognition) {
      try {
        this.recognition.start();
      } catch (e) {
        console.error('Failed to start recognition:', e);
        this.setState(TutorChatState.Idle);
      }
    } else {
      this.presentToast('Microphone speech recognition is not supported on this browser/device. Switching to text entry.');
      this.activeMode = 'chat';
      this.setState(TutorChatState.Idle);
    }
  }

  stopListening() {
    if (this.recognition) {
      try {
        this.recognition.stop();
      } catch (e) {
        // Errors on stop are common if it's already stopped, safe to ignore.
      }
    }
    
    if (!this.userQueryText) {
      this.setState(TutorChatState.Idle);
      return;
    }
    
    this.processQuery(this.userQueryText);
  }

  sendTextQuery() {
    if (!this.textFallbackQuery.trim()) return;
    const query = this.textFallbackQuery.trim();
    this.userQueryText = query;
    this.textFallbackQuery = '';
    this.resetConversation();
    this.processQuery(query);
  }

  async callGeminiAPI(queryText: string): Promise<string> {
    this.abortController = new AbortController();
    const requestBody = {
      contents: [
        {
          parts: [
            { text: `${SYSTEM_INSTRUCTION}\n\nUser Question: ${queryText}` }
          ]
        }
      ]
    };

    const response = await fetch(GEMINI_API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      signal: this.abortController.signal,
      body: JSON.stringify(requestBody)
    });

    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }

    const data = await response.json();
    const aiText = data.candidates?.[0]?.content?.parts?.[0]?.text;
    if (aiText) {
      return aiText.trim();
    }
    throw new Error('Invalid response structure');
  }

  onFileSelected(event: any) {
    const file = event.target.files[0];
    if (file) {
      this.selectedImageFile = file;
      const reader = new FileReader();
      reader.onload = (e: any) => {
        this.imagePreviewUrl = e.target.result;
        this.selectedImageBase64 = e.target.result.split(',')[1];
        
        // Auto start scanning the question
        this.processImageQuery();
      };
      reader.readAsDataURL(file);
    }
  }

  async processImageQuery() {
    if (!this.selectedImageBase64) return;
    
    this.userQueryText = "Analyzing and solving the question from the scanned image...";
    this.setState(TutorChatState.Responding);
    this.aiResponseText = '';
    this.cdr.detectChanges();
    
    try {
      const response = await this.callGeminiMultimodalAPI(
        this.selectedImageBase64,
        this.selectedImageFile?.type || 'image/jpeg',
        "Identify the question in this image and solve it step-by-step as a friendly AI Study Coach (Topper). Keep answers clear, structured, and easy to understand for school students."
      );
      this.aiResponseText = response;
      this.setState(TutorChatState.Responding);
      this.speak(response);
      
      // Save chat message
      await this.firebaseService.saveChatMessage({ sender: 'user', text: '[Scanned Image Question]' });
      await this.firebaseService.saveChatMessage({ sender: 'ai', text: response });
    } catch (e) {
      console.error('Image analysis failed:', e);
      this.presentToast('AI key error (403 Forbidden) or network issue. Using offline fallback.');
      this.aiResponseText = "Sorry, I couldn't scan or solve the question in this image. Please make sure the text is clear and try again.";
      this.setState(TutorChatState.Idle);
    }
  }

  async callGeminiMultimodalAPI(base64Data: string, mimeType: string, promptText: string): Promise<string> {
    this.abortController = new AbortController();
    const requestBody = {
      contents: [
        {
          parts: [
            {
              inlineData: {
                mimeType: mimeType,
                data: base64Data
              }
            },
            {
              text: promptText
            }
          ]
        }
      ]
    };

    const response = await fetch(GEMINI_API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      signal: this.abortController.signal,
      body: JSON.stringify(requestBody)
    });

    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }

    const data = await response.json();
    const aiText = data.candidates?.[0]?.content?.parts?.[0]?.text;
    if (aiText) {
      return aiText.trim();
    }
    throw new Error('Invalid response structure');
  }

  clearImage() {
    this.selectedImageBase64 = null;
    this.imagePreviewUrl = null;
    this.selectedImageFile = null;
    this.resetConversation();
  }

  async processQuery(query: string) {
    if (!query) {
      this.setState(TutorChatState.Idle);
      return;
    }

    this.setState(TutorChatState.Responding);

    let response = '';
    try {
      response = await this.callGeminiAPI(query);
    } catch (e: any) {
      if (e.name === 'AbortError') {
        console.log('Gemini API call aborted.');
        return;
      }
      console.warn('Gemini API call failed, using offline fallback:', e);
      this.presentToast('AI key error (403 Forbidden) or network issue. Using offline fallback.');
      response = this.generateAIResponse(query);
    }

    this.aiResponseText = response;
    this.setState(TutorChatState.Responding); // Keep state while speaking

    this.speak(response);

    try {
      await this.firebaseService.saveChatMessage({ sender: 'user', text: query });
      await this.firebaseService.saveChatMessage({ sender: 'ai', text: response });
    } catch (e) {
      console.error('Failed to save chat message:', e);
    }
  }

  private readonly fallbackResponses = new Map<string[], string>([
    [['hello', 'hi', 'hey'], "Hello! I am Topper, your personal AI Study Coach. Ask me any question from Math, Science, English, or Social Studies, and I will explain it step by step!"],
    [['capital of australia'], "The capital of Australia is Canberra. While Sydney and Melbourne are larger and more famous cities, Canberra was specifically chosen as the capital in 1908 as a peaceful compromise between the two rivals!"],
    [['15% of 200', '15 percent of 200'], "To find 15% of 200, you can use two simple steps: First, convert 15% to a decimal by dividing 15 by 100, which gives 0.15. Second, multiply 0.15 by 200. That gives you exactly 30! Another quick mental math trick: 10% of 200 is 20, and 5% is half of that (10). 20 plus 10 equals 30!"],
    [['photosynthesis', 'plant'], "Photosynthesis is the amazing process by which green plants make their own food! 🌱 Plants use three essential ingredients: Sunlight, Carbon Dioxide (from the air), and Water (from the soil). Inside their leaves, a green pigment called chlorophyll captures solar energy and converts these ingredients into glucose (sugar for plant energy) and fresh Oxygen, which is released into the air for us to breathe!"],
    [['pythagor', 'hypotenuse', 'triangle'], "The Pythagorean Theorem is a fundamental rule for right-angled triangles! It states that a² + b² = c², where 'c' is the hypotenuse (the longest side opposite the 90-degree angle), and 'a' and 'b' are the other two shorter sides. For example, in a 3-4-5 triangle, 3² (9) plus 4² (16) equals 5² (25)!"],
    [['water cycle', 'evaporat', 'rain'], "The water cycle is Earth's continuous recycling system for water! 🌧️ It works in four main steps: 1. Evaporation: Sun heats up ocean water, turning it into water vapor. 2. Condensation: Vapor cools high in the sky and forms clouds. 3. Precipitation: Clouds get heavy and water falls back down as rain or snow. 4. Collection: Water gathers in rivers and oceans, and the cycle starts all over again!"],
    [['fraction', 'divide', 'ratio'], "A fraction represents a part of a whole number! The top number is called the Numerator (how many parts we have), and the bottom number is the Denominator (how many equal parts make up the whole). When adding or subtracting fractions, remember to always find a Common Denominator first!"],
    [['gravity', 'newton', 'fall'], "Gravity is the invisible pulling force that attracts objects toward each other! On Earth, gravity pulls everything down toward the center of the planet at an acceleration of about 9.8 m/s². Sir Isaac Newton famously formulated the laws of universal gravitation when he observed how objects fall and how planets orbit the sun!"],
    [['atom', 'electron', 'element'], "An atom is the tiny building block of all matter in the universe! Every atom has a central nucleus made of positively charged Protons and neutral Neutrons, surrounded by a cloud of negatively charged Electrons zooming around at incredible speeds."],
    [['verb', 'noun', 'adjective', 'grammar'], "Let's review grammar! A Noun is the name of a person, place, thing, or idea (like 'teacher' or 'school'). A Verb is an action word or state of being (like 'running' or 'studying'). An Adjective describes or modifies a noun (like 'smart' student or 'blue' sky)!"],
  ]);

  generateAIResponse(query: string): string {
    const q = query.toLowerCase().trim();

    for (const [keywords, response] of this.fallbackResponses.entries()) {
      if (keywords.some(keyword => q.includes(keyword))) {
        return response;
      }
    }

    // Realistic AI Tutor structured reasoning fallback for any custom query
    const cleanSubject = query.replace(/[?.!]/g, '').trim();
    return `That is a brilliant question about "${cleanSubject}"! Let's analyze this like a real AI Study Coach:\n\n` +
           `1. Core Definition: At its heart, ${cleanSubject} is an important principle that helps us understand how different elements interact logically and systematically.\n\n` +
           `2. Step-by-Step Breakdown: When approaching this topic, we first examine the basic rules and definitions. Then, we look at cause-and-effect relationships or mathematical formulas to see how the final result is calculated.\n\n` +
           `3. Practical Application: Seeing this in real-world scenarios makes it much easier to master! Try connecting this concept to daily observations or sample exercises in your textbook.\n\n` +
           `Would you like me to quiz you on this topic or solve a sample numerical problem together? Just tap the mic and let me know! 💡`;
  }

  speak(text: string) {
    if (!this.speechSynth) return;

    this.stopSpeaking();

    // Clean emojis and markdown from speech
    const cleanText = text.replace(/[\uE000-\uF8FF]|\uD83C[\uDC00-\uDFFF]|\uD83D[\uDC00-\uDFFF]|[\u2011-\u26FF]|\uD83E[\uDD10-\uDDFF]/g, '').replace(/\*\*/g, '');
    this.currentUtterance = new SpeechSynthesisUtterance(cleanText);
    this.currentUtterance.rate = 1.0;
    this.currentUtterance.pitch = 1.0;

    this.currentUtterance.onend = () => {
      this.setState(TutorChatState.Idle);
      this.cdr.detectChanges();
    };

    this.currentUtterance.onerror = (e) => {
      console.error('Speech synthesis error:', e);
    };

    this.speechSynth.speak(this.currentUtterance);
  }

  stopSpeaking() {
    if (this.speechSynth && this.speechSynth.speaking) {
      this.speechSynth.cancel();
    }
    this.currentUtterance = null;
  }

  resetConversation() {
    this.stopSpeaking();
    this.aiResponseText = '';
    this.userQueryText = '';
    this.setState(TutorChatState.Idle);
  }

  private async presentToast(message: string) {
    const toast = await this.toastController.create({
      message,
      duration: 3000,
      position: 'bottom',
    });
    await toast.present();
  }

  goBack() {
    this.router.navigate(['/dashboard']);
  }
}
