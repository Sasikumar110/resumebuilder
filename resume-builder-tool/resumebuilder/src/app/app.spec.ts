import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { App } from './app';

describe('App', () => {
  beforeEach(() => {
    spyOn(window, 'fetch').and.resolveTo(
      new Response(
        JSON.stringify({
          personal: {
            name: 'Sasikumar G',
            email: 'kumarganesan110@gmail.com',
            phone: '9626962049'
          },
          summary: '',
          skills: ['Java', 'Angular'],
          experience: [
            {
              company: 'ABC Corp',
              role: 'Developer',
              start: '2022',
              end: 'Present',
              description: 'Worked on projects'
            }
          ],
          education: [
            {
              institution: 'Sri Krishna College of Technology',
              degree: 'B.Tech',
              start: '2016',
              end: '2020'
            }
          ]
        }),
        {
          status: 200,
          headers: { 'Content-Type': 'application/json' }
        }
      )
    );
  });

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [provideZonelessChangeDetection()]
    }).compileComponents();
  });

  it('should create the app', () => {
    const fixture = TestBed.createComponent(App);
    const app = fixture.componentInstance;
    expect(app).toBeTruthy();
  });

  it('should render title', () => {
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('h1')?.textContent).toContain('Resume Builder AI');
  });
});
