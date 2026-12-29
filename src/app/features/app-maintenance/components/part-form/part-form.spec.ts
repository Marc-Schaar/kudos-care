import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { BikeComponent, ComponentSlot } from '../../models/maintenance.models';
import { PartForm } from './part-form';

describe('PartForm: ersetzen', () => {
  function setup() {
    TestBed.configureTestingModule({
      imports: [PartForm],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const old = {
      id: 7,
      label: 'Shimano Kette',
      brand: 'Shimano',
      model_name: 'Kette',
      custom_warn_km: 3000,
      custom_warn_days: null,
    } as BikeComponent;
    const slot = { id: 3, template_detail: {}, mounted_component: old } as unknown as ComponentSlot;
    const fixture = TestBed.createComponent(PartForm);
    fixture.componentRef.setInput('slot', slot);
    fixture.componentRef.setInput('replaces', old);
    fixture.detectChanges();
    const results: number[] = [];
    fixture.componentInstance.replaced.subscribe(({ newId }) => results.push(newId));
    return {
      form: fixture.componentInstance,
      http: TestBed.inject(HttpTestingController),
      results,
    };
  }

  it('zieht erst das neue Teil auf und mustert dann das alte aus', () => {
    const { form, http, results } = setup();
    form.save();
    const add = http.expectOne((req) => req.url.endsWith('/slots/3/components/'));
    expect(add.request.body).toMatchObject({ brand: 'Shimano', mount: true, custom_warn_km: 3000 });
    http.expectNone((req) => req.url.endsWith('/retire/'));
    add.flush({ id: 8 });
    http.expectOne((req) => req.url.endsWith('/components/7/retire/')).flush({});
    expect(results).toEqual([8]);
  });

  it('lässt das alte im Keller, wenn der Haken fehlt', () => {
    const { form, http, results } = setup();
    form.retireOld.set(false);
    form.save();
    http.expectOne((req) => req.url.endsWith('/slots/3/components/')).flush({ id: 8 });
    http.expectNone((req) => req.url.endsWith('/retire/'));
    expect(results).toEqual([8]);
  });

  it('rührt das alte Teil nicht an, wenn das Anlegen scheitert', () => {
    const { form, http, results } = setup();
    form.save();
    http
      .expectOne((req) => req.url.endsWith('/slots/3/components/'))
      .flush({ error: 'x' }, { status: 400, statusText: 'Bad Request' });
    http.expectNone((req) => req.url.endsWith('/retire/'));
    expect(results).toEqual([]);
    expect(form.saving()).toBe(false);
  });
});
