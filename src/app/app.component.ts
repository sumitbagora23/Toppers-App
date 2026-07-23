import { Component } from '@angular/core';
import { IonApp, IonRouterOutlet, Platform } from '@ionic/angular/standalone';
import { FacebookAnalytics } from '@capgo/capacitor-facebook-analytics';

@Component({
  selector: 'app-root',
  templateUrl: 'app.component.html',
  imports: [IonApp, IonRouterOutlet],
})
export class AppComponent {
  constructor(private platform: Platform) {
    this.platform.ready().then(() => {
      this.initFacebook();
    });
  }

  async initFacebook() {
    try {
      await FacebookAnalytics.initAppEvents();
      console.log('Facebook SDK initialized');
    } catch (error) {
      console.error('❌ FB init failed:', error);
    }
  }
}
