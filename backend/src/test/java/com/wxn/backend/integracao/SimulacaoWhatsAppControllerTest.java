package com.wxn.backend.integracao;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(properties = {
		"wxn.whatsapp.simulacao-habilitada=true",
		"wxn.dados-demo=false"
})
@AutoConfigureMockMvc
class SimulacaoWhatsAppControllerTest {

	@Autowired
	private MockMvc mvc;

	@Test
	void simulaMensagemEDevolveRespostaDoChatbot() throws Exception {
		mvc.perform(post("/api/simulacao/whatsapp")
					.contentType(MediaType.APPLICATION_JSON)
					.content("""
							{"telefone":"5581999991234","nome":"Cliente teste","texto":"oi"}
							"""))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.status").value("EM_ATENDIMENTO_BOT"))
				.andExpect(jsonPath("$.mensagens.length()").value(2))
				.andExpect(jsonPath("$.mensagens[1].origem").value("BOT"));
	}

	@Test
	void integracoesIndicamSimuladorHabilitado() throws Exception {
		mvc.perform(get("/api/integracoes"))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.simulacaoHabilitada").value(true));
	}
}
